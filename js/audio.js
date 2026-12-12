// Audio engine: one AudioContext, looping music with crossfades, synthesized effects.
import { playSfx } from './sfx.js';

const SFX_GAIN = 0.8;

export function createAudio({ musicOn = true, sfxOn = true, manifestUrl = 'audio/music.json' } = {}) {
  let ctx = null;
  let musicBus = null;
  let sfxBus = null;
  let manifest = null;
  const buffers = {}; // name -> { buffer, loopStart, loopEnd }
  let current = null; // { name, src, gain }
  let wanted = null; // track the game wants now
  let pausedByGame = false;
  let hidden = typeof document !== 'undefined' && document.hidden;

  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    musicBus = ctx.createGain();
    musicBus.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_GAIN;
    sfxBus.connect(ctx.destination);
  }

  // Call synchronously at the start of a tap handler (iPhone needs the user gesture).
  function unlock() {
    if (!ctx) build();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
    // A one-sample silent buffer started inside the gesture fully unlocks iOS output.
    const b = ctx.createBuffer(1, 1, ctx.sampleRate);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start();
    return ctx.resume().then(() => sync());
  }

  // The MP3 decoder may keep the encoder delay as near-silence at the start.
  // The loop itself starts on sound (crossfaded), so the first audible sample marks loopStart.
  function loopPoints(buffer, loopSeconds) {
    const d = buffer.getChannelData(0);
    const maxSkip = Math.min(d.length, Math.floor(buffer.sampleRate * 0.06));
    let i = 0;
    while (i < maxSkip && Math.abs(d[i]) < 1e-4) i++;
    if (i === maxSkip) i = 0;
    const loopStart = i / buffer.sampleRate;
    return { loopStart, loopEnd: Math.min(buffer.duration, loopStart + loopSeconds) };
  }

  async function loadMusic() {
    if (!ctx) build();
    manifest = await (await fetch(manifestUrl)).json();
    await Promise.all(Object.entries(manifest).map(async ([name, m]) => {
      const data = await (await fetch(m.file)).arrayBuffer();
      const buffer = await new Promise((res, rej) => ctx.decodeAudioData(data, res, rej));
      buffers[name] = m.loop ? { buffer, ...loopPoints(buffer, m.loopSeconds) } : { buffer };
    }));
    sync();
  }

  function stopCurrent(fadeMs) {
    if (!current) return;
    const { src, gain } = current;
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
    src.onended = null;
    try { src.stop(t + fadeMs / 1000 + 0.02); } catch { /* already stopped */ }
    current = null;
  }

  function start(name, fadeMs) {
    const b = buffers[name];
    const m = manifest[name];
    const src = ctx.createBufferSource();
    src.buffer = b.buffer;
    if (m.loop) {
      src.loop = true;
      src.loopStart = b.loopStart;
      src.loopEnd = b.loopEnd;
    }
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(m.gain, t + fadeMs / 1000);
    src.connect(gain).connect(musicBus);
    src.start(t, m.loop ? b.loopStart : 0);
    if (!m.loop) {
      src.onended = () => {
        if (current && current.src === src) current = null;
        if (wanted === name) { wanted = 'menu'; sync(); }
      };
    }
    current = { name, src, gain };
  }

  // Make the playing track match the wanted state.
  function sync(fadeMs = 400) {
    if (!ctx || ctx.state !== 'running') return;
    const shouldPlay = musicOn && !pausedByGame && !hidden && wanted && buffers[wanted];
    if (!shouldPlay) { stopCurrent(150); return; }
    if (current && current.name === wanted) return;
    stopCurrent(fadeMs);
    start(wanted, fadeMs);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      hidden = document.hidden;
      if (!ctx) return;
      if (hidden) { sync(); ctx.suspend(); } else { ctx.resume().then(() => sync()); }
    });
  }

  return {
    unlock,
    loadMusic,
    playMusic(name, fadeMs = 400) { wanted = name; sync(fadeMs); },
    pauseMusic() { pausedByGame = true; sync(); },
    resumeMusic() { pausedByGame = false; sync(); },
    setMusicOn(b) { musicOn = b; sync(); },
    setSfxOn(b) { sfxOn = b; },
    sfx(name, opts) {
      if (!ctx || !sfxOn || ctx.state !== 'running') return;
      playSfx(ctx, sfxBus, name, ctx.currentTime, opts);
    },
    get ctx() { return ctx; },
    // For tests and the sound board.
    state() {
      return {
        ctx: ctx ? ctx.state : 'none',
        playing: current ? current.name : null,
        wanted,
        loaded: Object.keys(buffers),
        loops: Object.fromEntries(Object.entries(buffers).map(([k, v]) => [k, {
          duration: v.buffer.duration, loopStart: v.loopStart ?? null, loopEnd: v.loopEnd ?? null,
        }])),
      };
    },
  };
}
