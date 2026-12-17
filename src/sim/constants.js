// All gameplay tuning lives here. Units are roughly "metres", time in seconds.
// The arena is centred on the origin: x is width, y is up, z is length.
// Blue (team 0) defends the -z goal, Orange (team 1) defends the +z goal.

export const ARENA = {
  halfWidth: 52,
  halfLength: 78,
  height: 28,
  goalHalfWidth: 11,
  goalHeight: 8.5,
  goalDepth: 9,
};

export const GRAVITY = 30;

export const BALL = {
  radius: 2.2,
  floorBounce: 0.6,
  wallBounce: 0.7,
  maxSpeed: 65,
  airDrag: 0.06,
  rollFriction: 0.35,
};

export const CAR = {
  // Hitbox half-extents (the car's origin is the centre of this box).
  halfWidth: 1.15,
  halfHeight: 0.55,
  halfLength: 2.0,
  wallRadius: 1.8,

  maxSpeed: 26,
  maxReverse: 14,
  maxBoostSpeed: 44,
  accel: 30,
  brake: 70,
  coastDecel: 6,
  boostAccel: 36,
  turnRate: 2.7,
  grip: 9,

  jumpSpeed: 13,
  doubleJumpSpeed: 10,
  dodgeSpeed: 14,
  dodgeWindow: 1.3,
  flipDuration: 0.55,
  airTurnRate: 2.4,
  airPitchRate: 2.8,

  boostStart: 33,
  boostMax: 100,
  boostUse: 33,
};

// How the ball reacts when a car hits it.
export const HIT = {
  restitution: 0.4,
  extra: 0.15,
  carSlow: 0.2,
  lift: 0.55, // scales the upward part of a hit (1 = pure physics)
};

export const MATCH_SECONDS = 180;
export const KICKOFF_SECONDS = 3;
export const GOAL_PAUSE_SECONDS = 3;

export const TEAMS = [
  { name: 'Blue', color: 0x2f8cff, css: '#2f8cff' },
  { name: 'Orange', color: 0xff8a1f, css: '#ff8a1f' },
];

// [x, z, big]. Big pads refill to 100; small pads give 12.
export const BOOST_PADS = [
  [-46, -70, true], [46, -70, true], [-46, 70, true], [46, 70, true],
  [-48, 0, true], [48, 0, true],
  [0, -40, false], [0, 40, false],
  [-24, -22, false], [24, -22, false], [-24, 22, false], [24, 22, false],
  [-28, -54, false], [28, -54, false], [-28, 54, false], [28, 54, false],
  [0, -66, false], [0, 66, false],
  [-12, 0, false], [12, 0, false],
];

// [x offset, distance from centre]. Orange gets the mirrored spot.
export const KICKOFF_SPOTS = [
  [0, 52], [-20, 42], [20, 42], [-10, 58], [10, 58],
];
