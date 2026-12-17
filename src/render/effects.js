import * as THREE from 'three';

const MAX = 700;
const _o = new THREE.Object3D();
const _c = new THREE.Color();

/** Pooled cube particles (boost flames, sparks, goal confetti) in one draw call. */
export class Effects {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      MAX,
    );
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.p = [];
    _o.scale.setScalar(0);
    _o.updateMatrix();
    for (let i = 0; i < MAX; i++) {
      this.p.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1, g: 0, rx: 0, ry: 0, dead: true });
      this.mesh.setMatrixAt(i, _o.matrix);
      this.mesh.setColorAt(i, _c.set(0xffffff));
    }
    this.next = 0;
    scene.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz, life, size, color, gravity = 0) {
    const i = this.next;
    this.next = (this.next + 1) % MAX;
    const p = this.p[i];
    p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = life; p.max = life;
    p.size = size; p.g = gravity;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6;
    p.dead = false;
    this.mesh.setColorAt(i, _c.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }

  burst(x, y, z, colors, count, speed, life = 1.6, size = 0.6, gravity = 22) {
    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const v = speed * (0.35 + Math.random() * 0.65);
      this.spawn(
        x, y, z,
        Math.cos(th) * s * v, Math.abs(u) * v * 0.9 + 4, Math.sin(th) * s * v,
        life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8),
        colors[i % colors.length], gravity,
      );
    }
  }

  update(dt) {
    if (dt <= 0) return;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.dead) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.dead = true;
        _o.scale.setScalar(0);
        _o.updateMatrix();
        this.mesh.setMatrixAt(i, _o.matrix);
        continue;
      }
      p.vy -= p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.1) {
        p.y = 0.1;
        p.vy *= -0.4;
        p.vx *= 0.8;
        p.vz *= 0.8;
      }
      p.rx += dt * 6;
      p.ry += dt * 4;
      _o.position.set(p.x, p.y, p.z);
      _o.rotation.set(p.rx, p.ry, 0);
      _o.scale.setScalar(p.size * (p.life / p.max));
      _o.updateMatrix();
      this.mesh.setMatrixAt(i, _o.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() {
    for (const p of this.p) p.life = Math.min(p.life, 0.001);
  }
}
