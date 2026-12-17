const $ = (id) => document.getElementById(id);

/** The on-screen score, clock, boost meter and big messages. */
export class Hud {
  constructor() {
    this.el = {
      root: $('hud'),
      blue: $('score-blue'),
      orange: $('score-orange'),
      clock: $('clock'),
      ring: $('boost-ring'),
      boost: $('boost-value'),
      countdown: $('countdown'),
      msg: $('message'),
      cam: $('cam-hint'),
    };
    this.reset();
  }

  reset() {
    this.cache = {};
    this.msgTimer = 0;
    this.lastCount = 0;
    this.el.msg.className = 'message';
    this.el.countdown.className = 'countdown';
  }

  show(visible) {
    this.el.root.hidden = !visible;
  }

  setCam(on) {
    this.el.cam.textContent = `Ball cam: ${on ? 'ON' : 'OFF'} · press C`;
  }

  flash(title, sub = '', cls = '', seconds = 1.5) {
    const m = this.el.msg;
    m.replaceChildren();
    const t = document.createElement('div');
    t.className = 'title';
    t.textContent = title;
    m.append(t);
    if (sub) {
      const s = document.createElement('div');
      s.className = 'sub';
      s.textContent = sub;
      m.append(s);
    }
    m.className = 'message';
    void m.offsetWidth; // restart the pop-in transition
    m.className = `message show ${cls}`;
    this.msgTimer = seconds;
  }

  text(key, el, value) {
    if (this.cache[key] !== value) {
      this.cache[key] = value;
      el.textContent = value;
    }
  }

  /** onCount(n) is called once per countdown number (3, 2, 1). */
  update(game, dt, onCount) {
    this.text('blue', this.el.blue, String(game.score[0]));
    this.text('orange', this.el.orange, String(game.score[1]));

    let clock;
    if (game.overtime) clock = 'OVERTIME';
    else {
      const s = Math.ceil(game.timeLeft);
      clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }
    if (this.cache.clock !== clock) this.el.clock.classList.toggle('ot', game.overtime);
    this.text('clock', this.el.clock, clock);

    const b = Math.round(game.cars[0].boost);
    if (this.cache.boostN !== b) {
      this.cache.boostN = b;
      this.el.ring.style.setProperty('--p', b);
      this.el.boost.textContent = b;
    }

    if (game.phase === 'kickoff') {
      const n = Math.ceil(game.phaseTime);
      if (n !== this.lastCount && n > 0) {
        this.lastCount = n;
        this.el.countdown.textContent = n;
        this.el.countdown.className = 'countdown';
        void this.el.countdown.offsetWidth;
        this.el.countdown.className = 'countdown show';
        onCount?.(n);
      }
    } else if (this.lastCount) {
      this.lastCount = 0;
      this.el.countdown.className = 'countdown';
    }

    if (this.msgTimer > 0) {
      this.msgTimer -= dt;
      if (this.msgTimer <= 0) this.el.msg.className = 'message';
    }
  }
}
