import { ARENA } from './constants.js';

const A = ARENA;

function bounceAxis(vel, axis, sign, bounce) {
  // sign: the direction that points into the wall.
  const v = vel[axis] * sign;
  if (v <= 0) return 0;
  vel[axis] = -vel[axis] * bounce;
  return v;
}

/**
 * Keeps a sphere of radius r inside the arena (and inside a goal once it
 * has entered one). Mutates pos and vel. Returns the impact speed of the
 * hardest contact this step, for sounds.
 */
export function collideArena(pos, vel, r, wallBounce, floorY, floorBounce = wallBounce) {
  let impact = 0;

  if (pos.y < floorY) {
    pos.y = floorY;
    if (vel.y < 0) {
      impact = Math.max(impact, -vel.y);
      const v = -vel.y * floorBounce;
      vel.y = v < 1.5 ? 0 : v; // stop tiny endless bounces
    }
  }

  const ceil = A.height - r;
  if (pos.y > ceil) {
    pos.y = ceil;
    impact = Math.max(impact, bounceAxis(vel, 'y', 1, wallBounce));
  }

  const sz = pos.z >= 0 ? 1 : -1;
  const az = Math.abs(pos.z);

  if (az > A.halfLength) {
    // Inside a goal: walls are the goal's sides, roof and back.
    const gx = A.goalHalfWidth - r;
    if (pos.x > gx) { pos.x = gx; impact = Math.max(impact, bounceAxis(vel, 'x', 1, wallBounce)); }
    if (pos.x < -gx) { pos.x = -gx; impact = Math.max(impact, bounceAxis(vel, 'x', -1, wallBounce)); }
    const gy = A.goalHeight - r;
    if (pos.y > gy) { pos.y = gy; impact = Math.max(impact, bounceAxis(vel, 'y', 1, wallBounce)); }
    const back = A.halfLength + A.goalDepth - r;
    if (az > back) { pos.z = sz * back; impact = Math.max(impact, bounceAxis(vel, 'z', sz, wallBounce)); }
    return impact;
  }

  const wx = A.halfWidth - r;
  if (pos.x > wx) { pos.x = wx; impact = Math.max(impact, bounceAxis(vel, 'x', 1, wallBounce)); }
  if (pos.x < -wx) { pos.x = -wx; impact = Math.max(impact, bounceAxis(vel, 'x', -1, wallBounce)); }

  const inMouth = Math.abs(pos.x) <= A.goalHalfWidth - r && pos.y <= A.goalHeight - r;
  if (!inMouth && az > A.halfLength - r) {
    pos.z = sz * (A.halfLength - r);
    impact = Math.max(impact, bounceAxis(vel, 'z', sz, wallBounce));
  }
  return impact;
}
