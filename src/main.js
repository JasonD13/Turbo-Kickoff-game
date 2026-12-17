import './style.css';
import { Game } from './sim/game.js';
import { Bot } from './sim/bot.js';
import { CAR } from './sim/constants.js';
import { View } from './render/view.js';
import { Input } from './input.js';
import { audio } from './audio.js';
import { Hud } from './hud.js';
import { TouchControls } from './touch.js';

const STEP = 1 / 120; // physics runs at a fixed 120 Hz, whatever the screen's refresh rate
const $ = (id) => document.getElementById(id);

// Phones and tablets (a finger is the main pointer) get lighter graphics and touch controls.
const coarse = matchMedia('(pointer: coarse)');
const portrait = matchMedia('(orientation: portrait)');

const view = new View($('game'), { lowPower: coarse.matches });
const hud = new Hud();
const input = new Input($('game'));
const touch = new TouchControls($('touch'));
const screens = { menu: $('menu'), pause: $('pause'), end: $('end') };

let game = null;
let bot = null;
let paused = false;
let ballCam = true;
let acc = 0;
let last = performance.now();
let hitCooldown = 0;

function showScreen(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  if (name) screens[name].querySelector('.btn.primary')?.focus();
}

/** Show or hide the on-screen controls. A laptop with a touch screen switches as you use it. */
function setTouchMode(on) {
  document.body.classList.toggle('touch', on);
  input.touch = on ? touch.state : null;
  if (!on) touch.release();
}
setTouchMode(coarse.matches);
window.addEventListener('pointerdown', (e) => e.pointerType === 'touch' && setTouchMode(true), true);
window.addEventListener('keydown', () => !coarse.matches && setTouchMode(false), true);

/** On phones, go full screen so the browser's address bar doesn't eat the view. */
function goFullscreen() {
  if (!document.body.classList.contains('touch') || document.fullscreenElement) return;
  const el = document.documentElement;
  el.requestFullscreen?.({ navigationUI: 'hide' })
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {}); // not supported (e.g. iPhone Safari): play in the normal page
}

function startMatch() {
  audio.unlock();
  goFullscreen();
  const level = document.querySelector('input[name="level"]:checked')?.value || 'pro';
  game = new Game();
  bot = new Bot(game.cars[1], level);
  paused = false;
  acc = 0;
  view.bind(game);
  hud.reset();
  hud.setCam(ballCam);
  touch.setCam(ballCam);
  touch.release();
  hud.show(true);
  showScreen(null);
  document.activeElement?.blur();
  input.capture = true;
}

function setPaused(p) {
  if (!game || game.phase === 'ended') return;
  paused = p;
  input.capture = !p;
  touch.release();
  showScreen(p ? 'pause' : null);
  if (!p) document.activeElement?.blur();
}

function toMenu() {
  game = null;
  bot = null;
  paused = false;
  input.capture = false;
  hud.show(false);
  showScreen('menu');
}

function toggleCam() {
  ballCam = !ballCam;
  hud.setCam(ballCam);
  touch.setCam(ballCam);
}
touch.onPause = () => setPaused(true);
touch.onCamera = toggleCam;

function onEnded() {
  input.capture = false;
  const won = game.winner === 0;
  $('end-title').textContent = won ? 'You win!' : 'Bot wins';
  $('end-title').style.color = won ? 'var(--blue)' : 'var(--orange)';
  $('end-score').textContent = `${game.score[0]} – ${game.score[1]}`;
  audio.whistle();
  setTimeout(() => game?.phase === 'ended' && showScreen('end'), 1200);
}

$('play').addEventListener('click', startMatch);
$('again').addEventListener('click', startMatch);
$('resume').addEventListener('click', () => setPaused(false));
$('quit').addEventListener('click', toMenu);
$('menu-btn').addEventListener('click', toMenu);

input.onKey = (code) => {
  if (code === 'KeyM') {
    const muted = audio.toggleMute();
    if (game) hud.flash(muted ? 'Sound off' : 'Sound on', '', 'small', 1);
    return;
  }
  if (!game) return;
  if (code === 'Escape' || code === 'KeyP') setPaused(!paused);
  else if (code === 'KeyC' && !paused) toggleCam();
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game && !paused) setPaused(true);
});
// Turning a phone upright covers the game with the rotate hint, so pause underneath it.
portrait.addEventListener('change', () => {
  if (portrait.matches && document.body.classList.contains('touch') && game && !paused) setPaused(true);
});

function handleEvents() {
  for (const e of game.events) {
    switch (e.type) {
      case 'hit':
        if (hitCooldown <= 0) {
          audio.hit(e.strength);
          hitCooldown = 0.08;
        }
        view.onHit(e);
        break;
      case 'bounce': audio.bounce(e.strength); break;
      case 'bump': audio.bump(); break;
      case 'pad': if (e.car.team === 0) audio.pad(e.big); break;
      case 'jump':
      case 'dodge': if (e.car.team === 0) audio.jump(); break;
      case 'go':
        audio.beep(true);
        hud.flash('GO!', '', 'small', 0.7);
        break;
      case 'goal':
        audio.goal();
        view.onGoal(e);
        hud.flash('GOAL!', e.team === 0 ? 'You scored!' : 'The bot scored', e.team === 0 ? 'blue' : 'orange', 2.6);
        break;
      case 'overtime': hud.flash('OVERTIME', 'Next goal wins', '', 2.6); break;
      case 'ended': onEnded(); break;
    }
  }
  game.events.length = 0;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  hitCooldown -= dt;

  const pad = input.pollButtons();
  if (pad.pause && game) setPaused(!paused);
  if (pad.camera && game && !paused) toggleCam();

  const running = game && !paused;
  if (running) {
    acc += dt;
    while (acc >= STEP) {
      game.step(STEP, [input.read(), bot.update(game, STEP)]);
      acc -= STEP;
    }
    handleEvents();
    hud.update(game, dt, () => audio.beep(false));
  }

  view.update(game, running || !game ? dt : 0, ballCam); // menu keeps animating; pause freezes

  const me = game?.cars[0];
  audio.engine(
    me ? Math.min(1, Math.abs(me.forwardSpeed) / CAR.maxBoostSpeed) : 0,
    !!me?.boosting,
    !!running && game.phase !== 'ended',
  );
  view.adaptQuality(dt, running);
  view.render();
}

showScreen('menu');
requestAnimationFrame(frame);
// Testing shortcuts: ?play starts a match; add &autopilot to let a bot drive your car,
// and &warp=6 to fast-forward 6 seconds of play before the first frame.
const params = new URLSearchParams(location.search);
if (params.has('play')) {
  startMatch();
  if (params.has('autopilot')) {
    const pilot = new Bot(game.cars[0], 'allstar');
    input.read = () => pilot.update(game, STEP);
  }
  for (let t = Number(params.get('warp')) || 0; t > 0; t -= STEP) {
    game.step(STEP, [input.read(), bot.update(game, STEP)]);
    view.update(game, STEP, ballCam);
  }
}
