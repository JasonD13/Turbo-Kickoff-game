import { clamp } from './sim/util.js';

const STICK_RADIUS = 60; // px the thumb can travel from where it first landed
const DEADZONE = 0.12;

/**
 * On-screen controls for phones and tablets: a floating joystick on the left half,
 * Jump and Boost buttons on the right, plus pause and camera buttons.
 * They only appear on touch screens (see setTouchMode in main.js).
 */
export class TouchControls {
  constructor(root) {
    this.root = root;
    this.state = { throttle: 0, steer: 0, jump: false, boost: false };
    this.onPause = null;
    this.onCamera = null;

    this.zone = root.querySelector('.stick-zone');
    this.base = root.querySelector('.stick-base');
    this.knob = root.querySelector('.stick-knob');
    this.stickId = null;
    this.origin = { x: 0, y: 0 };

    this.zone.addEventListener('pointerdown', (e) => this.stickStart(e));
    this.zone.addEventListener('pointermove', (e) => this.stickMove(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      this.zone.addEventListener(type, (e) => this.stickEnd(e));
    }

    this.hold(root.querySelector('[data-touch="jump"]'), 'jump');
    this.hold(root.querySelector('[data-touch="boost"]'), 'boost');
    root.querySelector('[data-touch="pause"]').addEventListener('click', () => this.onPause?.());
    root.querySelector('[data-touch="camera"]').addEventListener('click', () => this.onCamera?.());
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** A button that is "on" while a finger is on it. */
  hold(btn, key) {
    const set = (on) => {
      this.state[key] = on;
      btn.classList.toggle('down', on);
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.setPointerCapture(e.pointerId);
      set(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      btn.addEventListener(type, () => set(false));
    }
  }

  stickStart(e) {
    if (this.stickId !== null) return;
    e.preventDefault();
    this.stickId = e.pointerId;
    this.zone.setPointerCapture(e.pointerId);
    const r = this.zone.getBoundingClientRect();
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.left = `${e.clientX - r.left}px`;
    this.base.style.top = `${e.clientY - r.top}px`;
    this.base.classList.add('active');
    this.stickMove(e);
  }

  stickMove(e) {
    if (e.pointerId !== this.stickId) return;
    let dx = (e.clientX - this.origin.x) / STICK_RADIUS;
    let dy = (e.clientY - this.origin.y) / STICK_RADIUS;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    this.knob.style.transform = `translate(${dx * STICK_RADIUS}px, ${dy * STICK_RADIUS}px)`;
    // Rescale past the deadzone so small thumb moves still give fine control.
    const shape = (v) => (Math.abs(v) < DEADZONE ? 0 : Math.sign(v) * (Math.abs(v) - DEADZONE) / (1 - DEADZONE));
    this.state.steer = clamp(shape(dx), -1, 1);
    this.state.throttle = clamp(-shape(dy), -1, 1); // push up = forward (and nose down in the air)
  }

  stickEnd(e) {
    if (e.pointerId !== this.stickId) return;
    this.stickId = null;
    this.state.steer = this.state.throttle = 0;
    this.knob.style.transform = '';
    this.base.classList.remove('active');
  }

  /** Let go of everything, e.g. when the game pauses. */
  release() {
    this.state.steer = this.state.throttle = 0;
    this.state.jump = this.state.boost = false;
    this.stickId = null;
    this.knob.style.transform = '';
    this.base.classList.remove('active');
    for (const b of this.root.querySelectorAll('.down')) b.classList.remove('down');
  }

  setCam(on) {
    const btn = this.root.querySelector('[data-touch="camera"]');
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Ball cam' : 'Free cam';
  }
}
