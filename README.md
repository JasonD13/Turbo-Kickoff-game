# Turbo Kickoff

Arcade car soccer in the browser: low-poly cars, boost, jumps, flips and a computer opponent.
Built with [Three.js](https://threejs.org) and [Vite](https://vite.dev). No other dependencies,
and every sound is generated in code, so there are no asset files.

## Run it

```bash
npm install      # first time only
npm run dev      # then open http://localhost:5173
```

### Play on your phone

1. Connect the phone to the same Wi-Fi as the computer.
2. Run `npm run phone` instead of `npm run dev`. Vite prints a **Network** address,
   for example `http://192.168.0.182:5173/`. Open that on the phone.
3. If Windows asks whether to allow Node.js on networks, allow it on **Private** networks.

On a phone you get touch controls: drag on the left half to drive, and use the JUMP and
BOOST buttons on the right. Hold the phone sideways. Graphics are lighter on phones, and
the game lowers its resolution by itself if the frame rate drops.

`npm run build` makes a static copy in `dist/` that you can put on any web host.
`npm test` runs the physics and bot checks in Node (no browser needed).

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | Drive and steer |
| Shift or left mouse | Boost |
| Space | Jump; press again in the air to double jump |
| Space + direction (in the air) | Flip/dodge that way: the way to hit the ball hard |
| W / S in the air | Tilt the nose (hold S + boost to fly) |
| C | Ball cam on/off |
| M / Esc | Mute / pause |

On a touch screen: drag on the left half to drive, JUMP and BOOST buttons on the right,
pause and camera buttons at the top left.

A gamepad works too: RT/LT drive, left stick steer, A jump, B boost, Y camera, Start pause.

## How the code is laid out

```
src/
  sim/         the game itself: pure logic, no graphics (also runs in Node for tests)
    constants.js   every tuning number: arena size, speeds, jump height, boost...
    car.js         driving, jumping, flips, air control
    ball.js        ball flight and bounces
    arena.js       walls, floor, ceiling and goal collisions
    collisions.js  car vs ball, car vs car
    game.js        match flow: kickoff, scoring, clock, overtime, boost pads
    bot.js         the computer opponent (Rookie / Pro / All-Star)
  render/      what you see: Three.js scene, models, camera, particles
  main.js      game loop (physics at a fixed 120 Hz) and menus
  input.js     keyboard, mouse and gamepad
  touch.js     on-screen joystick and buttons for phones
  audio.js     synthesised sound effects
  hud.js       score, clock, boost meter, messages
test/sim-smoke.mjs   headless checks: speeds, jumps, hits, full bot-vs-bot matches
```

To change how the game feels, start with `src/sim/constants.js`.

Testing shortcuts: `http://localhost:5173/?play` jumps straight into a match;
add `&autopilot` to let a bot drive your car, and `&warp=10` to skip ahead 10 seconds.
