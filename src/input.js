import { clamp } from './sim/util.js';

// Keys whose browser default (scrolling, Sticky Keys focus moves) we block while driving.
const GAME_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight',
]);

const deadzone = (v, dz = 0.15) => (Math.abs(v) < dz ? 0 : v);

/** Keyboard + mouse + gamepad + touch, read as one set of driving inputs. */
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouseBoost = false;
    this.capture = false; // true while a match is being played
    this.onKey = null;
    this.prevPad = {};
    this.touch = null; // TouchControls state, set by main.js

    window.addEventListener('keydown', (e) => {
      if (this.capture && GAME_KEYS.has(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (!e.repeat) this.onKey?.(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseBoost = false;
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 0 && e.pointerType === 'mouse') this.mouseBoost = true;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) this.mouseBoost = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  gamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  read() {
    const k = (...codes) => codes.some((c) => this.keys.has(c));
    let throttle = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    let steer = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
    let jump = k('Space');
    let boost = k('ShiftLeft', 'ShiftRight') || this.mouseBoost;

    const pad = this.gamepad();
    if (pad) {
      const b = (i) => pad.buttons[i] || { pressed: false, value: 0 };
      const stickX = deadzone(pad.axes[0] || 0);
      const stickY = deadzone(pad.axes[1] || 0, 0.3);
      const triggers = b(7).value - b(6).value;
      if (stickX) steer = stickX;
      if (Math.abs(triggers) > 0.05) throttle = triggers;
      if (stickY) throttle = -stickY; // stick forward also tilts/dodges forward in the air
      jump = jump || b(0).pressed;
      boost = boost || b(1).pressed || b(2).pressed;
    }

    const t = this.touch;
    if (t) {
      if (t.steer) steer = t.steer;
      if (t.throttle) throttle = t.throttle;
      jump = jump || t.jump;
      boost = boost || t.boost;
    }

    return { throttle: clamp(throttle, -1, 1), steer: clamp(steer, -1, 1), jump, boost };
  }

  /** Edge-triggered gamepad menu buttons: Start = pause, Y = camera. */
  pollButtons() {
    const out = { pause: false, camera: false };
    const pad = this.gamepad();
    if (!pad) return out;
    for (const [name, idx] of [['pause', 9], ['camera', 3]]) {
      const now = !!pad.buttons[idx]?.pressed;
      if (now && !this.prevPad[name]) out[name] = true;
      this.prevPad[name] = now;
    }
    return out;
  }
}
