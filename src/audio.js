// All sounds are synthesised with Web Audio, so there are no audio files to load.
let ctx = null;
let master = null;
let engOsc = null;
let engGain = null;
let engFilter = null;
let noiseBuf = null;
let muted = false;
const VOLUME = 0.6;

function ensure() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    master.connect(ctx.destination);

    engOsc = ctx.createOscillator();
    engOsc.type = 'sawtooth';
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 400;
    engGain = ctx.createGain();
    engGain.gain.value = 0;
    engOsc.connect(engFilter).connect(engGain).connect(master);
    engOsc.start();

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function tone(freq, dur, type, vol, endFreq) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol, freq, attack = 0.005) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.05);
}

const level = (s, max) => Math.min(1, Math.max(0.15, s / max));

export const audio = {
  /** Must be called from a click/key handler (browsers block sound until then). */
  unlock: ensure,

  toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : VOLUME;
    return muted;
  },

  engine(speed01, boosting, on) {
    if (!ctx) return;
    const t = ctx.currentTime;
    engOsc.frequency.setTargetAtTime(45 + speed01 * 110 + (boosting ? 25 : 0), t, 0.05);
    engFilter.frequency.setTargetAtTime(300 + speed01 * 900 + (boosting ? 400 : 0), t, 0.05);
    engGain.gain.setTargetAtTime(on ? 0.035 + speed01 * 0.04 : 0, t, 0.08);
  },

  hit(strength) {
    const v = level(strength, 40);
    tone(170, 0.14, 'triangle', 0.45 * v, 55);
    noise(0.09, 0.3 * v, 1400);
  },

  bounce(strength) {
    tone(110, 0.1, 'sine', 0.2 * level(strength, 40), 60);
  },

  bump() {
    noise(0.15, 0.25, 500);
  },

  pad(big) {
    tone(big ? 520 : 760, 0.14, 'sine', 0.15, big ? 1040 : 1150);
  },

  jump() {
    noise(0.12, 0.08, 700, 0.02);
  },

  beep(high) {
    tone(high ? 880 : 440, high ? 0.4 : 0.16, 'square', 0.1);
  },

  goal() {
    for (const f of [392, 523, 659, 784]) tone(f, 1.1, 'sawtooth', 0.06);
    noise(2.4, 0.3, 900, 0.25); // crowd roar
  },

  whistle() {
    tone(1800, 0.5, 'square', 0.06, 1700);
  },
};
