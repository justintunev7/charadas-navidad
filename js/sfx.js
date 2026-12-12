// Synthesized sound effects (Web Audio). Works with AudioContext and OfflineAudioContext.
export const SFX_NAMES = ['tap', 'select', 'count', 'go', 'correct', 'pass', 'tick', 'timeUp', 'countUp', 'star', 'confetti'];

const noiseCache = new WeakMap();
function noiseBuffer(ctx) {
  if (!noiseCache.has(ctx)) {
    const len = Math.floor(ctx.sampleRate * 1);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 12345; // deterministic noise so renders are repeatable
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x3fffffff) - 1;
    }
    noiseCache.set(ctx, buf);
  }
  return noiseCache.get(ctx);
}

// One enveloped oscillator. `to` = end frequency for a glide.
function tone(ctx, dest, { type = 'sine', freq, to, t, dur, gain = 0.3, attack = 0.005, vibrato }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  if (vibrato) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = vibrato.rate;
    lg.gain.value = vibrato.depth;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(ctx, dest, { t, dur, gain = 0.2, type = 'highpass', freq = 6000, q = 1 }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// Sleigh-bell shake: inharmonic partials with short decays plus bright noise.
function bells(ctx, dest, t, { hits = 3, gain = 0.12, spacing = 0.055 } = {}) {
  const ratios = [1, 2.76, 5.4, 8.93];
  for (let h = 0; h < hits; h++) {
    const th = t + h * spacing;
    const base = 2400 + (h % 2) * 180;
    ratios.forEach((r, i) => tone(ctx, dest, { freq: base * r > 18000 ? 17000 : base * r, t: th, dur: 0.12 - i * 0.02, gain: gain / (i + 1) }));
    noise(ctx, dest, { t: th, dur: 0.08, gain: gain * 0.6, freq: 7000 });
  }
}

const SOUNDS = {
  tap(ctx, d, t) {
    tone(ctx, d, { freq: 900, to: 420, t, dur: 0.07, gain: 0.35 });
    return 0.09;
  },
  select(ctx, d, t) {
    tone(ctx, d, { type: 'triangle', freq: 600, to: 1300, t, dur: 0.14, gain: 0.3 });
    bells(ctx, d, t + 0.06, { hits: 4 });
    return 0.4;
  },
  count(ctx, d, t) {
    tone(ctx, d, { freq: 820, t, dur: 0.1, gain: 0.4 });
    noise(ctx, d, { t, dur: 0.03, gain: 0.15, type: 'bandpass', freq: 1800, q: 4 });
    return 0.12;
  },
  go(ctx, d, t) {
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => tone(ctx, d, { type: 'triangle', freq: f, t, dur: 0.45, gain: 0.16 }));
    bells(ctx, d, t, { hits: 4 });
    return 0.5;
  },
  correct(ctx, d, t) {
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      tone(ctx, d, { freq: f, t: t + i * 0.06, dur: 0.45, gain: 0.18 });
      tone(ctx, d, { type: 'triangle', freq: f * 2, t: t + i * 0.06, dur: 0.2, gain: 0.05 });
    });
    [3520, 4186, 4699].forEach((f, i) => tone(ctx, d, { freq: f, t: t + 0.25 + i * 0.05, dur: 0.15, gain: 0.05 }));
    return 0.7;
  },
  pass(ctx, d, t) {
    tone(ctx, d, { freq: 420, to: 140, t, dur: 0.38, gain: 0.35, vibrato: { rate: 14, depth: 35 } });
    return 0.4;
  },
  tick(ctx, d, t) {
    tone(ctx, d, { freq: 1250, t, dur: 0.045, gain: 0.3 });
    noise(ctx, d, { t, dur: 0.02, gain: 0.1, type: 'bandpass', freq: 2500, q: 5 });
    return 0.06;
  },
  timeUp(ctx, d, t) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1400;
    lp.connect(d);
    tone(ctx, lp, { type: 'sawtooth', freq: 110, t, dur: 0.5, gain: 0.22 });
    tone(ctx, lp, { type: 'sawtooth', freq: 116, t, dur: 0.5, gain: 0.22 });
    tone(ctx, d, { freq: 1400, to: 280, t: t + 0.5, dur: 0.6, gain: 0.25, attack: 0.03 });
    return 1.15;
  },
  countUp(ctx, d, t, opts = {}) {
    const step = Math.min(opts.step ?? 0, 24);
    const f = 880 * 2 ** (step / 12);
    tone(ctx, d, { type: 'square', freq: f, t, dur: 0.06, gain: 0.08 });
    tone(ctx, d, { freq: f * 1.5, t: t + 0.03, dur: 0.07, gain: 0.12 });
    return 0.11;
  },
  star(ctx, d, t) {
    tone(ctx, d, { freq: 1318.5, t, dur: 0.6, gain: 0.2 });
    tone(ctx, d, { freq: 1975.5, t: t + 0.02, dur: 0.55, gain: 0.12 });
    tone(ctx, d, { freq: 120, to: 50, t, dur: 0.15, gain: 0.45 });
    return 0.65;
  },
  confetti(ctx, d, t) {
    tone(ctx, d, { freq: 220, to: 60, t, dur: 0.12, gain: 0.45 });
    noise(ctx, d, { t, dur: 0.45, gain: 0.25, type: 'bandpass', freq: 2200, q: 0.8 });
    bells(ctx, d, t + 0.1, { hits: 3, gain: 0.08 });
    return 0.5;
  },
};

export function playSfx(ctx, dest, name, when = ctx.currentTime, opts = {}) {
  const fn = SOUNDS[name];
  if (!fn) throw new Error(`Unknown sound: ${name}`);
  return fn(ctx, dest, when, opts);
}
