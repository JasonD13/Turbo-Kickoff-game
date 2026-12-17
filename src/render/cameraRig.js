import * as THREE from 'three';
import { clamp } from '../sim/util.js';

const _want = new THREE.Vector3();
const _look = new THREE.Vector3();
const _dir = new THREE.Vector3();

/**
 * Chase camera. Car cam sits behind the car; ball cam sits on the line from
 * the ball through the car, so the ball is always ahead of you.
 */
export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.pos = new THREE.Vector3(0, 10, -90);
    this.look = new THREE.Vector3();
    this.dir = new THREE.Vector3(0, 0, 1);
    this.fov = camera.fov;
    this.snapNext = true;
  }

  snap() {
    this.snapNext = true;
  }

  update(dt, car, ball, ballCam) {
    const fwdX = Math.sin(car.yaw);
    const fwdZ = Math.cos(car.yaw);

    _dir.set(fwdX, 0, fwdZ);
    if (ballCam) {
      const bx = ball.pos.x - car.pos.x;
      const bz = ball.pos.z - car.pos.z;
      if (bx * bx + bz * bz > 9) _dir.set(bx, 0, bz).normalize();
    }

    const snap = this.snapNext;
    this.snapNext = false;
    const k = (rate) => (snap ? 1 : 1 - Math.exp(-rate * dt));

    this.dir.lerp(_dir, k(7)).normalize();

    const lift = ballCam ? clamp((ball.pos.y - car.pos.y) * 0.12, 0, 4) : 0;
    _want.copy(car.pos).addScaledVector(this.dir, -11);
    _want.y = Math.max(1.5, car.pos.y + 4.2 + lift);
    this.pos.lerp(_want, k(10));

    if (ballCam) {
      _look.copy(car.pos).lerp(ball.pos, 0.4);
      _look.y += 1.5;
    } else {
      _look.copy(car.pos).addScaledVector(this.dir, 6);
      _look.y = car.pos.y + 1.5;
    }
    this.look.lerp(_look, k(12));

    const fovWant = 72 + (car.boosting ? 8 : 0) + clamp(Math.abs(car.forwardSpeed) - 20, 0, 24) * 0.15;
    this.fov += (fovWant - this.fov) * k(4);

    this.camera.position.copy(this.pos);
    this.camera.lookAt(this.look);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
