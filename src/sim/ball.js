import { Vector3 } from 'three';
import { BALL, GRAVITY } from './constants.js';
import { collideArena } from './arena.js';

export class Ball {
  constructor() {
    this.pos = new Vector3();
    this.vel = new Vector3();
    this.reset();
  }

  reset() {
    this.pos.set(0, BALL.radius, 0);
    this.vel.set(0, 0, 0);
  }

  /** Returns the impact speed against the arena this step. */
  step(dt) {
    const v = this.vel;
    v.y -= GRAVITY * dt;
    v.multiplyScalar(1 - BALL.airDrag * dt);

    const rolling = this.pos.y <= BALL.radius + 0.05 && Math.abs(v.y) < 2;
    if (rolling) {
      const f = 1 - BALL.rollFriction * dt;
      v.x *= f;
      v.z *= f;
    }

    const speed = v.length();
    if (speed > BALL.maxSpeed) v.multiplyScalar(BALL.maxSpeed / speed);

    this.pos.addScaledVector(v, dt);
    return collideArena(this.pos, v, BALL.radius, BALL.wallBounce, BALL.radius, BALL.floorBounce);
  }
}
