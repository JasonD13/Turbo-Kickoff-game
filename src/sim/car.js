import { Vector3 } from 'three';
import { CAR, GRAVITY } from './constants.js';
import { collideArena } from './arena.js';
import { clamp } from './util.js';

const _hf = new Vector3();
const _lat = new Vector3();
const _f3 = new Vector3();

export const NO_INPUT = Object.freeze({ throttle: 0, steer: 0, jump: false, boost: false });

/**
 * Arcade car. yaw = 0 faces +z; positive steer (right) lowers yaw.
 * pitch > 0 is nose up (only used in the air).
 */
export class Car {
  constructor(team) {
    this.team = team;
    this.pos = new Vector3();
    this.vel = new Vector3();
    this.place(0, 0, 0);
  }

  place(x, z, yaw) {
    this.pos.set(x, CAR.halfHeight, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.boost = CAR.boostStart;
    this.onGround = true;
    this.jumpHeld = false;
    this.jumped = false;
    this.doubleJumped = false;
    this.timeSinceJump = 0;
    this.flipTime = -1;
    this.flipF = 0;
    this.flipS = 0;
    this.boosting = false;
    this.steer = 0;
    this.forwardSpeed = 0;
  }

  forward(out) {
    const cp = Math.cos(this.pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
  }

  up(out) {
    const sp = Math.sin(this.pitch);
    return out.set(-Math.sin(this.yaw) * sp, Math.cos(this.pitch), -Math.cos(this.yaw) * sp);
  }

  /** Local +x axis (the driver's left). */
  side(out) {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }

  step(input, dt, events) {
    const jumpPressed = input.jump && !this.jumpHeld;
    this.jumpHeld = input.jump;
    this.steer = input.steer;
    this.boosting = input.boost && this.boost > 0;
    if (this.boosting) this.boost = Math.max(0, this.boost - CAR.boostUse * dt);

    if (this.onGround) this.drive(input, dt, jumpPressed, events);
    else this.fly(input, dt, jumpPressed, events);

    if (this.flipTime >= 0) {
      this.flipTime += dt;
      if (this.flipTime >= CAR.flipDuration) this.flipTime = -1;
    }

    this.pos.addScaledVector(this.vel, dt);

    if (this.pos.y <= CAR.halfHeight) {
      const landing = -this.vel.y;
      this.pos.y = CAR.halfHeight;
      if (this.vel.y < 0) this.vel.y = 0;
      if (!this.onGround) {
        this.onGround = true;
        this.jumped = false;
        this.doubleJumped = false;
        this.pitch = 0;
        this.flipTime = -1;
        if (landing > 6) events.push({ type: 'land', car: this, strength: landing });
      }
    } else if (this.pos.y > CAR.halfHeight + 0.02) {
      this.onGround = false;
    }

    collideArena(this.pos, this.vel, CAR.wallRadius, 0.15, CAR.halfHeight, 0);

    this.forwardSpeed = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw);
  }

  drive(input, dt, jumpPressed, events) {
    _hf.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    let speed = this.vel.x * _hf.x + this.vel.z * _hf.z;
    _lat.set(this.vel.x - _hf.x * speed, 0, this.vel.z - _hf.z * speed);

    // Steering: needs some speed to turn, and turns a little wider when fast.
    const abs = Math.abs(speed);
    const turnGrip = clamp(abs / 5, 0, 1) * (1 - 0.4 * clamp(abs / CAR.maxBoostSpeed, 0, 1));
    this.yaw -= input.steer * CAR.turnRate * turnGrip * (speed >= 0 ? 1 : -1) * dt;

    const t = input.throttle;
    if (t !== 0) {
      const s = Math.sign(t);
      const a = Math.abs(t);
      if (speed * s < -0.5) {
        speed += s * CAR.brake * a * dt; // pressing against the motion brakes
      } else {
        const limit = (s > 0 ? CAR.maxSpeed : CAR.maxReverse) * a;
        if (speed * s < limit) speed = s * Math.min(limit, speed * s + CAR.accel * a * dt);
        else speed = s * Math.max(limit, speed * s - CAR.coastDecel * dt); // ease off to a lighter throttle
      }
    } else if (!this.boosting) {
      const d = CAR.coastDecel * dt;
      speed = Math.abs(speed) <= d ? 0 : speed - Math.sign(speed) * d;
    }

    if (this.boosting) speed = Math.min(CAR.maxBoostSpeed, speed + CAR.boostAccel * dt);
    else if (speed > CAR.maxSpeed) speed = Math.max(CAR.maxSpeed, speed - 10 * dt);

    _hf.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    _lat.multiplyScalar(Math.exp(-CAR.grip * dt));
    this.vel.x = _hf.x * speed + _lat.x;
    this.vel.z = _hf.z * speed + _lat.z;

    if (jumpPressed) {
      this.vel.y = CAR.jumpSpeed;
      this.onGround = false;
      this.jumped = true;
      this.doubleJumped = false;
      this.timeSinceJump = 0;
      events.push({ type: 'jump', car: this });
    }
  }

  fly(input, dt, jumpPressed, events) {
    this.timeSinceJump += dt;
    this.vel.y -= GRAVITY * dt;

    if (this.flipTime < 0) {
      this.yaw -= input.steer * CAR.airTurnRate * dt;
      // W tips the nose down, S tips it up.
      this.pitch = clamp(this.pitch - input.throttle * CAR.airPitchRate * dt, -1.3, 1.3);
    }

    if (this.boosting) this.vel.addScaledVector(this.forward(_f3), CAR.boostAccel * dt);

    const canSecondJump = !this.doubleJumped && (!this.jumped || this.timeSinceJump < CAR.dodgeWindow);
    if (jumpPressed && canSecondJump) {
      this.doubleJumped = true;
      const mag = Math.hypot(input.throttle, input.steer);
      if (mag > 0.3) {
        // Dodge: a quick flip that shoves the car in the held direction.
        const f = input.throttle / mag;
        const s = input.steer / mag;
        const sy = Math.sin(this.yaw);
        const cy = Math.cos(this.yaw);
        this.vel.x += (sy * f - cy * s) * CAR.dodgeSpeed;
        this.vel.z += (cy * f + sy * s) * CAR.dodgeSpeed;
        this.vel.y = Math.max(0, this.vel.y * 0.3);
        this.flipTime = 0;
        this.flipF = f;
        this.flipS = s;
        events.push({ type: 'dodge', car: this });
      } else {
        this.vel.y = Math.max(this.vel.y, 0) + CAR.doubleJumpSpeed;
        events.push({ type: 'jump', car: this });
      }
    }

    const cap = CAR.maxBoostSpeed * 1.1;
    const sp = this.vel.length();
    if (sp > cap) this.vel.multiplyScalar(cap / sp);
  }
}
