import { Vector3 } from 'three';
import { BALL, CAR, HIT } from './constants.js';
import { clamp } from './util.js';

const _x = new Vector3();
const _u = new Vector3();
const _f = new Vector3();
const _d = new Vector3();
const _n = new Vector3();
const _rv = new Vector3();

const _dp = new Vector3();
const _dv = new Vector3();
const _dir = new Vector3();

/**
 * Finds where a car's hitbox (oriented box) touches the ball (sphere).
 * Fills `out.n` (push direction, world space) and `out.pen`; returns false if apart.
 */
function carBallContact(car, ball, out) {
  car.side(_x);
  car.up(_u);
  car.forward(_f);
  _d.subVectors(ball.pos, car.pos);

  const lx = _d.dot(_x);
  const ly = _d.dot(_u);
  const lz = _d.dot(_f);
  let nx = lx - clamp(lx, -CAR.halfWidth, CAR.halfWidth);
  let ny = ly - clamp(ly, -CAR.halfHeight, CAR.halfHeight);
  let nz = lz - clamp(lz, -CAR.halfLength, CAR.halfLength);

  const r = BALL.radius;
  const distSq = nx * nx + ny * ny + nz * nz;
  if (distSq >= r * r) return false;

  let dist = Math.sqrt(distSq);
  if (dist < 1e-4) {
    // Ball centre inside the car: push it out over the bonnet.
    nx = 0; ny = 0.5; nz = 1; dist = 0;
  } else {
    nx /= dist; ny /= dist; nz /= dist;
  }
  out.n.set(0, 0, 0).addScaledVector(_x, nx).addScaledVector(_u, ny).addScaledVector(_f, nz).normalize();
  out.pen = r - dist;
  return true;
}

const _contact = { n: new Vector3(), pen: 0 };

/**
 * Resolves every car against the ball from the same starting state and adds
 * the results, so no car wins a 50/50 just by being checked last (a head-on
 * squeeze pops the ball up instead). Writes each car's closing speed into
 * `strengths` (0 = no hit).
 */
export function resolveCarsBall(cars, ball, strengths) {
  _dp.set(0, 0, 0);
  _dv.set(0, 0, 0);
  for (let i = 0; i < cars.length; i++) {
    strengths[i] = 0;
    const car = cars[i];
    if (!carBallContact(car, ball, _contact)) continue;
    const n = _contact.n;
    _dp.addScaledVector(n, _contact.pen);

    const vn = _rv.subVectors(ball.vel, car.vel).dot(n);
    if (vn >= 0) continue;

    // Shots are aimed by the contact normal, but flattened a little so that
    // a hit off the bonnet is a drive rather than a lob.
    _dir.copy(n);
    _dir.y *= HIT.lift;
    _dir.normalize();
    _dv.addScaledVector(_dir, -(1 + HIT.restitution) * vn + Math.max(0, car.vel.dot(n)) * HIT.extra);
    car.vel.addScaledVector(n, vn * HIT.carSlow);
    strengths[i] = -vn;
  }
  ball.pos.add(_dp);
  ball.vel.add(_dv);
}

/** Simple sphere bump between two cars. Returns closing speed. */
export function collideCars(a, b) {
  const R = CAR.wallRadius * 1.7;
  _d.subVectors(b.pos, a.pos);
  const d2 = _d.lengthSq();
  if (d2 >= R * R || d2 < 1e-6) return 0;

  const d = Math.sqrt(d2);
  _n.copy(_d).divideScalar(d);
  const pen = R - d;
  a.pos.addScaledVector(_n, -pen / 2);
  b.pos.addScaledVector(_n, pen / 2);
  a.pos.y = Math.max(a.pos.y, CAR.halfHeight);
  b.pos.y = Math.max(b.pos.y, CAR.halfHeight);

  const vn = _rv.subVectors(b.vel, a.vel).dot(_n);
  if (vn >= 0) return 0;
  const j = (-(1 + 0.4) * vn) / 2;
  a.vel.addScaledVector(_n, -j);
  b.vel.addScaledVector(_n, j);
  return -vn;
}
