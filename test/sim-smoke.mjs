// Headless checks of the game simulation (no browser needed): `npm test`.
import assert from 'node:assert/strict';
import { Game } from '../src/sim/game.js';
import { Bot } from '../src/sim/bot.js';
import { Car, NO_INPUT } from '../src/sim/car.js';
import { ARENA, BALL, CAR } from '../src/sim/constants.js';

const STEP = 1 / 120;
const ev = [];
const run = (car, input, seconds) => {
  for (let i = 0; i < seconds * 120; i++) car.step(input, STEP, ev);
};

// 1. Driving straight reaches top speed, boost goes faster.
{
  const c = new Car(0);
  c.place(0, -55, 0);
  run(c, { ...NO_INPUT, throttle: 1 }, 2);
  console.log(`top speed: ${c.forwardSpeed.toFixed(1)} (max ${CAR.maxSpeed})`);
  assert.ok(Math.abs(c.forwardSpeed - CAR.maxSpeed) < 0.5);
  c.place(0, -55, 0);
  c.boost = 100;
  run(c, { ...NO_INPUT, throttle: 1, boost: true }, 2.5);
  console.log(`boost speed: ${c.forwardSpeed.toFixed(1)} (max ${CAR.maxBoostSpeed})`);
  assert.ok(c.forwardSpeed > 40);
}

// 2. Steering right while facing +z heads towards -x (screen right, camera behind).
{
  const c = new Car(0);
  c.place(0, -40, 0);
  run(c, { ...NO_INPUT, throttle: 1 }, 0.5);
  run(c, { ...NO_INPUT, throttle: 1, steer: 1 }, 0.5);
  assert.ok(c.pos.x < -0.5, `expected x < 0, got ${c.pos.x}`);
}

// 3. Jump and double jump heights.
{
  const c = new Car(0);
  c.place(0, 0, 0);
  let top = 0;
  c.step({ ...NO_INPUT, jump: true }, STEP, ev);
  for (let i = 0; i < 240; i++) { c.step(NO_INPUT, STEP, ev); top = Math.max(top, c.pos.y); }
  console.log(`single jump top: ${top.toFixed(2)}`);
  assert.ok(c.onGround && top > 3);
  c.step({ ...NO_INPUT, jump: true }, STEP, ev);
  c.step(NO_INPUT, STEP, ev);
  c.step({ ...NO_INPUT, jump: true }, STEP, ev);
  top = 0;
  for (let i = 0; i < 240; i++) { c.step(NO_INPUT, STEP, ev); top = Math.max(top, c.pos.y); }
  console.log(`double jump top: ${top.toFixed(2)}`);
  assert.ok(top > 6);
}

// 4. A car driving into a resting ball sends it forwards.
{
  const g = new Game({ random: () => 0 });
  g.phase = 'playing';
  g.cars[1].place(30, 30, 0);
  g.cars[0].place(0, -10, 0);
  for (let i = 0; i < 120 && g.ball.vel.z < 1; i++) {
    g.step(STEP, [{ ...NO_INPUT, throttle: 1 }]);
  }
  console.log(`ball after hit: vz=${g.ball.vel.z.toFixed(1)} vy=${g.ball.vel.y.toFixed(1)}`);
  assert.ok(g.ball.vel.z > 15);
}

// 5. Full bot-vs-bot matches stay sane and end.
for (const [a, b] of [['allstar', 'pro'], ['pro', 'rookie'], ['rookie', 'rookie']]) {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const g = new Game({ random });
  const bots = [new Bot(g.cars[0], a), new Bot(g.cars[1], b)];
  let t = 0;
  let maxBall = 0;
  let touches = 0;
  while (g.phase !== 'ended' && t < 600) {
    g.step(STEP, [bots[0].update(g, STEP), bots[1].update(g, STEP)]);
    for (const e of g.events) if (e.type === 'hit') touches++;
    g.events.length = 0;
    t += STEP;
    const p = g.ball.pos;
    for (const v of [p, g.ball.vel, ...g.cars.flatMap((c) => [c.pos, c.vel])]) {
      assert.ok(Number.isFinite(v.x + v.y + v.z), 'NaN in simulation');
    }
    assert.ok(Math.abs(p.x) <= ARENA.halfWidth && p.y >= BALL.radius - 0.01 && p.y <= ARENA.height);
    assert.ok(Math.abs(p.z) <= ARENA.halfLength + ARENA.goalDepth);
    maxBall = Math.max(maxBall, g.ball.vel.length());
  }
  console.log(`${a} vs ${b}: ${g.score[0]}-${g.score[1]}${g.overtime ? ' (OT)' : ''}, ` +
    `${t.toFixed(0)}s, ${touches} hits, fastest ball ${maxBall.toFixed(0)}, phase=${g.phase}`);
  assert.ok(touches > 20, 'bots barely touched the ball');
}

console.log('All simulation checks passed.');
