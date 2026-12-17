import {
  ARENA, BALL, CAR, BOOST_PADS, KICKOFF_SPOTS,
  MATCH_SECONDS, KICKOFF_SECONDS, GOAL_PAUSE_SECONDS,
} from './constants.js';
import { Ball } from './ball.js';
import { Car, NO_INPUT } from './car.js';
import { resolveCarsBall, collideCars } from './collisions.js';

/**
 * The whole match, with no rendering. Call step() at a fixed rate.
 * Phases: kickoff (countdown) -> playing -> goal (pause) -> ... -> ended.
 * Things worth a sound or effect are pushed to `events`; the caller
 * reads and clears them.
 */
export class Game {
  constructor({ random = Math.random, matchSeconds = MATCH_SECONDS } = {}) {
    this.random = random;
    this.ball = new Ball();
    this.cars = [new Car(0), new Car(1)];
    this.pads = BOOST_PADS.map(([x, z, big]) => ({ x, z, big, timer: 0 }));
    this.score = [0, 0];
    this.timeLeft = matchSeconds;
    this.overtime = false;
    this.winner = -1;
    this.lastTouch = -1;
    this.events = [];
    this.startKickoff();
  }

  startKickoff() {
    const [x, d] = KICKOFF_SPOTS[Math.floor(this.random() * KICKOFF_SPOTS.length)];
    this.cars[0].place(x, -d, Math.atan2(-x, d));
    this.cars[1].place(-x, d, Math.atan2(x, -d));
    this.ball.reset();
    this.lastTouch = -1;
    this.phase = 'kickoff';
    this.phaseTime = KICKOFF_SECONDS;
    this.events.push({ type: 'kickoff' });
  }

  step(dt, inputs = []) {
    switch (this.phase) {
      case 'kickoff':
        this.phaseTime -= dt;
        if (this.phaseTime <= 0) {
          this.phase = 'playing';
          this.events.push({ type: 'go' });
        }
        break;

      case 'playing':
        this.simulate(dt, inputs, true);
        if (this.checkGoal()) break;
        if (!this.overtime) {
          this.timeLeft = Math.max(0, this.timeLeft - dt);
          // Like the real sport's buzzer rule: the match ends when the ball next touches the ground.
          if (this.timeLeft === 0 && this.ball.pos.y <= BALL.radius + 0.3) this.timeUp();
        }
        break;

      case 'goal':
        this.simulate(dt, inputs, false);
        this.phaseTime -= dt;
        if (this.phaseTime <= 0) {
          if (this.overtime) this.finish();
          else if (this.timeLeft === 0) this.timeUp();
          else this.startKickoff();
        }
        break;
    }
  }

  simulate(dt, inputs, ballLive) {
    const ev = this.events;
    for (let i = 0; i < this.cars.length; i++) this.cars[i].step(inputs[i] || NO_INPUT, dt, ev);
    this.updatePads(dt);

    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const s = collideCars(this.cars[i], this.cars[j]);
        if (s > 8) ev.push({ type: 'bump', strength: s });
      }
    }

    if (!ballLive) return;
    const ball = this.ball;
    const impact = ball.step(dt);
    if (impact > 8) ev.push({ type: 'bounce', strength: impact });

    const strengths = (this._strengths ||= []);
    resolveCarsBall(this.cars, ball, strengths);
    for (let i = 0; i < this.cars.length; i++) {
      const s = strengths[i];
      if (s > 0) {
        this.lastTouch = this.cars[i].team;
        if (s > 4) ev.push({ type: 'hit', strength: s, car: this.cars[i], x: ball.pos.x, y: ball.pos.y, z: ball.pos.z });
      }
    }
  }

  updatePads(dt) {
    for (const pad of this.pads) {
      if (pad.timer > 0) {
        pad.timer = Math.max(0, pad.timer - dt);
        continue;
      }
      const rr = pad.big ? 3.2 : 2.2;
      for (const car of this.cars) {
        if (car.boost >= CAR.boostMax || car.pos.y > 3) continue;
        const dx = car.pos.x - pad.x;
        const dz = car.pos.z - pad.z;
        if (dx * dx + dz * dz < rr * rr) {
          car.boost = Math.min(CAR.boostMax, car.boost + (pad.big ? 100 : 12));
          pad.timer = pad.big ? 10 : 4;
          this.events.push({ type: 'pad', big: pad.big, car });
          break;
        }
      }
    }
  }

  checkGoal() {
    const z = this.ball.pos.z;
    if (Math.abs(z) <= ARENA.halfLength + BALL.radius) return false;
    const team = z > 0 ? 0 : 1; // ball in the +z goal means Blue scored
    this.score[team]++;
    const p = this.ball.pos;
    this.events.push({ type: 'goal', team, x: p.x, y: p.y, z: p.z });
    this.phase = 'goal';
    this.phaseTime = GOAL_PAUSE_SECONDS;
    return true;
  }

  timeUp() {
    if (this.score[0] === this.score[1]) {
      this.overtime = true;
      this.events.push({ type: 'overtime' });
      this.startKickoff();
    } else {
      this.finish();
    }
  }

  finish() {
    this.phase = 'ended';
    this.winner = this.score[0] > this.score[1] ? 0 : 1;
    this.events.push({ type: 'ended', winner: this.winner });
  }
}
