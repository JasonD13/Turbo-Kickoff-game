import * as THREE from 'three';
import { BALL, CAR, KICKOFF_SECONDS, TEAMS } from '../sim/constants.js';
import { clamp } from '../sim/util.js';
import { buildArena, skyTexture } from './arena.js';
import { createBallModel, createCarModel, createPadModel } from './models.js';
import { Effects } from './effects.js';
import { CameraRig } from './cameraRig.js';

const _v = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _q = new THREE.Quaternion();
const FLAME = [0xffe066, 0xffb020, 0xff6a1a];

/** Everything you see. Reads the Game each frame; never changes it. */
export class View {
  /** lowPower: phones and tablets get a lower resolution and a smaller shadow map. */
  constructor(canvas, { lowPower = false } = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio, lowPower ? 1.25 : 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.slowTime = 0;
    this.fastTime = 0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = (this.scene = new THREE.Scene());
    scene.background = skyTexture();
    scene.fog = new THREE.Fog(0xcdeeff, 220, 520);

    this.camera = new THREE.PerspectiveCamera(72, 1, 0.1, 900);
    this.rig = new CameraRig(this.camera);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x6b8f5a, 1.9));
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(50, 110, 35);
    sun.castShadow = true;
    const shadowSize = lowPower ? 1024 : 2048;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(sun.shadow.camera, { left: -100, right: 100, top: 100, bottom: -100, near: 10, far: 260 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);

    const { crowd, clouds } = buildArena(scene);
    this.crowd = crowd;
    this.clouds = clouds;

    this.ball = createBallModel();
    scene.add(this.ball);
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(BALL.radius, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    scene.add(this.ballShadow);
    this.prevBall = new THREE.Vector3();

    this.cars = TEAMS.map((t) => {
      const m = createCarModel(t.color);
      scene.add(m.root);
      return m;
    });

    this.pads = [];
    this.effects = new Effects(scene);
    this.time = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Call when a new match starts. */
  bind(game) {
    for (const p of this.pads) this.scene.remove(p.group);
    this.pads = game.pads.map((pad) => {
      const m = createPadModel(pad.big);
      m.group.position.set(pad.x, 0, pad.z);
      this.scene.add(m.group);
      return m;
    });
    this.effects.clear();
    this.rig.snap();
    this.prevBall.copy(game.ball.pos);
  }

  onGoal(e) {
    const colors = [TEAMS[e.team].color, 0xffffff, TEAMS[e.team].color, 0xffd54a];
    this.effects.burst(e.x, e.y, e.z, colors, 260, 34, 2.2, 0.8);
    this.crowd.cheer();
  }

  onHit(e) {
    if (e.strength < 18) return;
    this.effects.burst(e.x, e.y, e.z, [0xffffff, 0xffe066], Math.min(30, e.strength), 14, 0.4, 0.3, 10);
  }

  update(game, dt, ballCam) {
    this.time += dt;
    this.crowd.update(this.time, dt);
    this.clouds.rotation.y += dt * 0.004;
    this.effects.update(dt);

    if (!game) {
      // Menu: slow orbit around the empty arena.
      const a = this.time * 0.07;
      this.camera.position.set(Math.sin(a) * 120, 42, Math.cos(a) * 140);
      this.camera.lookAt(0, 0, 0);
      for (const m of this.cars) m.root.visible = false;
      this.ball.position.set(0, BALL.radius, 0);
      this.ballShadow.position.set(0, 0.03, 0);
      return;
    }

    game.cars.forEach((car, i) => this.updateCar(this.cars[i], car, dt));

    // Ball: hide it after a goal (it "explodes").
    const ball = game.ball;
    const showBall = game.phase !== 'goal';
    this.ball.visible = this.ballShadow.visible = showBall;
    if (game.phase === 'kickoff' && game.phaseTime > KICKOFF_SECONDS - 0.05) {
      this.prevBall.copy(ball.pos);
      this.rig.snap();
    }
    _v.subVectors(ball.pos, this.prevBall);
    const moved = Math.hypot(_v.x, _v.z);
    if (moved > 1e-4 && moved < 5) {
      _axis.set(_v.z, 0, -_v.x).normalize();
      _q.setFromAxisAngle(_axis, moved / BALL.radius);
      this.ball.quaternion.premultiply(_q);
    }
    this.prevBall.copy(ball.pos);
    this.ball.position.copy(ball.pos);
    const h = clamp((ball.pos.y - BALL.radius) / 25, 0, 1);
    this.ballShadow.position.set(ball.pos.x, 0.03, ball.pos.z);
    this.ballShadow.scale.setScalar(1 - h * 0.5);
    this.ballShadow.material.opacity = 0.32 * (1 - h * 0.7);

    game.pads.forEach((pad, i) => {
      const m = this.pads[i];
      m.glow.visible = pad.timer <= 0;
      m.glow.position.y = m.baseY + (m.big ? Math.sin(this.time * 3 + i) * 0.25 : 0);
      m.glow.rotation.y += dt * 1.5;
    });

    this.rig.update(dt, game.cars[0], ball, ballCam);
  }

  updateCar(m, car, dt) {
    m.root.visible = true;
    m.root.position.copy(car.pos);
    const k = dt > 0 ? 1 - Math.exp(-14 * dt) : 0;
    m.pitch += (car.pitch - m.pitch) * k;
    m.root.rotation.set(-m.pitch, car.yaw, 0, 'YXZ');

    const speed = car.forwardSpeed;
    const leanWant = car.onGround ? car.steer * clamp(Math.abs(speed) / CAR.maxSpeed, 0, 1) * 0.07 : 0;
    m.lean += (leanWant - m.lean) * k;
    m.body.rotation.z = m.lean;

    if (car.flipTime >= 0) {
      const p = car.flipTime / CAR.flipDuration;
      const turn = Math.PI * 2 * (1 - (1 - p) * (1 - p));
      m.flip.rotation.set(turn * car.flipF, 0, turn * car.flipS);
    } else {
      m.flip.rotation.set(0, 0, 0);
    }

    m.spin += (speed * dt) / 0.48;
    for (const s of m.spinners) s.rotation.x = m.spin;
    for (const p of m.pivots) p.rotation.y = -car.steer * 0.45;

    if (car.boosting && dt > 0) {
      m.root.updateMatrixWorld();
      for (const side of [-0.45, 0.45]) {
        _v.set(side, -0.05, -2.3);
        m.root.localToWorld(_v);
        const back = -10 - Math.random() * 6;
        this.effects.spawn(
          _v.x, _v.y, _v.z,
          Math.sin(car.yaw) * back + car.vel.x * 0.6 + (Math.random() - 0.5) * 2,
          (Math.random() - 0.3) * 2,
          Math.cos(car.yaw) * back + car.vel.z * 0.6 + (Math.random() - 0.5) * 2,
          0.25 + Math.random() * 0.15, 0.35 + Math.random() * 0.3,
          FLAME[(Math.random() * FLAME.length) | 0],
        );
      }
    }
  }

  /**
   * If frames take too long for a few seconds in a row (under ~40 fps), render at a
   * lower resolution. Only steps down, so it never flickers back and forth.
   */
  adaptQuality(dt, running) {
    if (!running || dt >= 0.1 || this.pixelRatio <= 0.75) return;
    if (dt > 1 / 40) this.slowTime += dt;
    else this.fastTime += dt;
    if (this.fastTime > 3) this.slowTime = this.fastTime = 0; // mostly smooth: start over
    if (this.slowTime > 2) {
      this.pixelRatio = Math.max(0.75, this.pixelRatio - 0.25);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.resize();
      this.slowTime = this.fastTime = 0;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
