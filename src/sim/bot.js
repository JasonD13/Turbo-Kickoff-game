import { ARENA, BALL } from './constants.js';
import { clamp, wrapAngle } from './util.js';

export const BOT_LEVELS = {
  rookie: { throttle: 0.7, boost: false, boostReserve: 100, jump: false, lookahead: 0.2, reaction: 0.3 },
  pro: { throttle: 0.86, boost: true, boostReserve: 45, jump: true, lookahead: 0.5, reaction: 0.2 },
  allstar: { throttle: 1, boost: true, boostReserve: 0, jump: true, lookahead: 1.0, reaction: 0.03 },
};

const STOP = { throttle: 0, steer: 0, jump: false, boost: false };

/**
 * A simple computer driver. It aims for a spot behind the ball (on the line
 * from the ball to the goal it attacks), swinging round when it is on the
 * wrong side, and reverses out when stuck.
 */
export class Bot {
  constructor(car, level = 'pro', random = Math.random) {
    this.car = car;
    this.random = random;
    this.cfg = BOT_LEVELS[level] || BOT_LEVELS.pro;
    this.think = 0;
    this.tx = 0;
    this.tz = 0;
    this.mode = 'attack';
    this.stuck = 0;
    this.reverse = 0;
  }

  pickTarget(ball) {
    const A = ARENA;
    const car = this.car;
    const attack = car.team === 0 ? 1 : -1;
    const dist = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    const t = Math.min(dist / 35, this.cfg.lookahead);
    const px = clamp(ball.pos.x + ball.vel.x * t, -A.halfWidth + 2, A.halfWidth - 2);
    const pz = clamp(ball.pos.z + ball.vel.z * t, -A.halfLength + 2, A.halfLength - 2);

    let gx = -px;
    let gz = attack * (A.halfLength + 6) - pz;
    const gl = Math.hypot(gx, gz) || 1;
    gx /= gl;
    gz /= gl;

    const behind = (pz - car.pos.z) * attack; // > 0: we are between our goal and the ball
    const ownHalf = pz * attack < 8;
    const incoming = ball.vel.z * attack < -6;
    if (behind < -2 && (ownHalf || incoming)) {
      // Beaten and the ball is coming home: race back to the goal mouth.
      // Stand where the ball will cross our goal line.
      const goalZ = -attack * (A.halfLength - 4);
      let cx = px * 0.4;
      if (incoming) cx = ball.pos.x + ball.vel.x * ((goalZ - ball.pos.z) / ball.vel.z);
      this.tx = clamp(cx, -A.goalHalfWidth + 2, A.goalHalfWidth - 2);
      this.tz = goalZ;
      this.mode = 'defend';
    } else if (behind < -2) {
      // Wrong side: loop round beside the ball, back towards our own goal.
      const side = car.pos.x >= px ? 1 : -1;
      this.tx = px + side * 9;
      this.tz = pz - attack * 12;
      this.mode = 'recover';
    } else {
      const off = clamp(dist * 0.35, 0, 10);
      this.tx = px - gx * off;
      this.tz = pz - gz * off;
      this.mode = 'attack';
    }
    this.tx = clamp(this.tx, -A.halfWidth + 3, A.halfWidth - 3);
    this.tz = clamp(this.tz, -A.halfLength + 3, A.halfLength - 3);
  }

  update(game, dt) {
    const { car, cfg } = this;
    const ball = game.ball;
    if (game.phase !== 'playing' && game.phase !== 'goal') {
      this.think = 0;
      this.stuck = 0;
      this.reverse = 0;
      return STOP;
    }

    this.think -= dt;
    if (this.think <= 0) {
      this.think = cfg.reaction * (0.6 + this.random() * 0.8); // human-ish timing jitter
      this.pickTarget(ball);
    }

    const dx = this.tx - car.pos.x;
    const dz = this.tz - car.pos.z;
    const dist = Math.hypot(dx, dz);
    const err = wrapAngle(Math.atan2(dx, dz) - car.yaw);
    let steer = clamp(-err * 2.5, -1, 1);
    let throttle = cfg.throttle;
    let boost = false;
    let jump = false;

    if (this.reverse > 0) {
      this.reverse -= dt;
      return { throttle: -1, steer: -steer, jump: false, boost: false };
    }
    if (car.onGround && Math.abs(car.forwardSpeed) < 1.5) {
      this.stuck += dt;
      if (this.stuck > 1) {
        this.stuck = 0;
        this.reverse = 0.8;
      }
    } else {
      this.stuck = 0;
    }

    if (Math.abs(err) > 2.2 && dist < 12) {
      throttle = -cfg.throttle; // target is just behind us: back up
      steer = -steer;
    } else if (Math.abs(err) > 1.4 && car.forwardSpeed > 14) {
      throttle = -0.6; // too fast to turn round: brake first
    } else if (Math.abs(err) > 1.0) {
      throttle *= 0.6;
    }

    const ballDist = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    const kickoff = Math.abs(ball.pos.x) < 0.5 && Math.abs(ball.pos.z) < 0.5 && ball.vel.lengthSq() < 0.1;
    if (kickoff && Math.abs(err) < 0.3) throttle = 1; // every level contests the kickoff
    if (cfg.boost && car.onGround && throttle > 0 && Math.abs(err) < 0.3
      && (kickoff || (dist > 10 && (car.boost > cfg.boostReserve || this.mode === 'defend')))) {
      boost = true;
    }

    // Saves (every level, checked every step): a ball heading for our goal
    // that will reach us at roof-to-crossbar height gets a jump.
    const attack = car.team === 0 ? 1 : -1;
    const rx = car.pos.x - ball.pos.x;
    const rz = car.pos.z - ball.pos.z;
    const closing = (ball.vel.x * rx + ball.vel.z * rz) / (ballDist || 1);
    if (car.onGround && ball.vel.z * attack < -6 && closing > 6) {
      const tArrive = ballDist / closing;
      const yArrive = ball.pos.y + ball.vel.y * tArrive - 15 * tArrive * tArrive;
      if (tArrive < 0.45 && yArrive > BALL.radius + 1.2 && yArrive < 9) jump = true;
    }

    if (cfg.jump && this.mode === 'attack' && game.phase === 'playing') {
      if (car.onGround && ballDist < 7 && ball.pos.y > BALL.radius + 1.4 && ball.pos.y < 10 && Math.abs(err) < 0.5) {
        jump = true;
      } else if (!car.onGround && car.jumped && !car.doubleJumped && car.timeSinceJump > 0.2 && ballDist < 5) {
        jump = true; // flip into the ball
        throttle = 1;
        steer = 0;
      }
    }

    return { throttle, steer, jump, boost };
  }
}
