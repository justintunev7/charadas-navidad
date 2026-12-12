// Game controller: screens, round flow, tilt and button input, audio cues.
import { CATEGORIES, MIX } from './words.js';
import { createDeck } from './deck.js';
import { createRound, formatTime, rating } from './round.js';
import { elevationDeg, calibrationAngle, createTiltDetector } from './tilt.js';
import { createAudio } from './audio.js';
import { showBoard } from './board.js';
import * as device from './device.js';
import { icon } from './icons.js';
import { fireConfetti } from './confetti.js';
import { starBurst, flyPlusOne, shake, pop, fitText } from './fx.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const params = new URLSearchParams(location.search);
const FLASH_MS = 700;
const MOTION_TIMEOUT_MS = 1500;
const DURATIONS = [30, 60, 90, 120];

// ---------- storage & settings ----------
function safeStorage() {
  try {
    const s = window.localStorage;
    s.setItem('charadas.v1.probe', '1');
    s.removeItem('charadas.v1.probe');
    return s;
  } catch {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  }
}
const store = safeStorage();
const pref = (k, d) => store.getItem(`charadas.v1.${k}`) ?? d;
const setPref = (k, v) => { try { store.setItem(`charadas.v1.${k}`, String(v)); } catch { /* memory only */ } };

const settings = {
  seconds: DURATIONS.includes(Number(pref('duration', 60))) ? Number(pref('duration', 60)) : 60,
  music: pref('music', '1') === '1',
  sfx: pref('sfx', '1') === '1',
};
const overrideSec = Number(params.get('segundos')) > 0 ? Number(params.get('segundos')) : null;

const audio = createAudio({ musicOn: settings.music, sfxOn: settings.sfx });
const deck = createDeck({ categories: CATEGORIES, storage: store });
const wakeLock = device.createWakeLock();
const ALL = [...CATEGORIES, MIX];
const catById = (id) => ALL.find((c) => c.id === id);

const state = {
  screen: 'inicio',
  mode: 'buttons', // 'tilt' | 'buttons'
  phase: 'idle', // 'idle' | 'prep' | 'playing' | 'paused' | 'over'
  categoryId: null,
  round: null,
  started: false,
  item: null,
  itemShown: false,
  score: 0,
  lockedUntil: 0,
  detector: null,
  samples: [],
  lastValid: 0,
  listening: false,
  prepToken: 0,
  resultsToken: 0,
  lastSecond: null,
  loading: null,
};
window.__charadas = { audio, state };

// ---------- screens ----------
function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  document.body.dataset.screen = id;
  state.screen = id;
}

function setMode(mode) {
  state.mode = mode;
  document.body.classList.toggle('mode-tilt', mode === 'tilt');
  document.body.classList.toggle('mode-buttons', mode === 'buttons');
  $('game-buttons').hidden = mode !== 'buttons';
}

// ---------- decoration ----------
const BULBS = ['#e3263b', '#ffc93c', '#1fa463', '#9fdcff'];
function buildLights() {
  document.querySelectorAll('.lights').forEach((el) => {
    const n = 14;
    let d = 'M0 4';
    for (let i = 0; i < n; i++) d += ` Q${i * 100 + 50} 26 ${(i + 1) * 100} 4`;
    el.innerHTML = `<svg viewBox="0 0 ${n * 100} 30" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="#2b3b33" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`
      + Array.from({ length: n }, (_, i) => `<i class="bulb" style="left:${((i + 0.5) / n) * 100}%;top:22px;--b:${BULBS[i % 4]};--td:${(i * 0.37) % 1.6}s;--tw:${1.3 + (i % 3) * 0.35}s"></i>`).join('');
  });
}

function buildSnow() {
  const el = $('snow');
  el.innerHTML = Array.from({ length: 34 }, () => {
    const s = 2 + Math.random() * 5;
    return `<i class="flake" style="left:${Math.random() * 100}%;width:${s}px;height:${s}px;opacity:${0.35 + Math.random() * 0.5};--dur:${7 + Math.random() * 9}s;--delay:${-Math.random() * 14}s;--drift:${(Math.random() - 0.5) * 80}px"></i>`;
  }).join('');
}

const CARD_STYLE = {
  nacimiento: { c: '#ffc93c', lid: '#e8a91c', rib: '#e3263b', icon: '#a3122a' },
  tradiciones: { c: '#e3263b', lid: '#c41a30', rib: '#fffaf0', icon: '#e3263b' },
  comida: { c: '#a3122a', lid: '#850c21', rib: '#ffc93c', icon: '#a3122a' },
  villancicos: { c: '#1fa463', lid: '#168a52', rib: '#fffaf0', icon: '#137a47' },
  personajes: { c: '#9fdcff', lid: '#7cc8f2', rib: '#e3263b', icon: '#e3263b' },
  acciones: { c: 'repeating-linear-gradient(-45deg, #e3263b 0 14px, #fffaf0 14px 28px)', lid: '#e3263b', rib: '#1fa463', icon: '#e3263b' },
  mezcla: { c: '#e3263b', lid: '#ffc93c', rib: '#ffc93c', icon: '#b9820f' },
};
const BOW = '<svg class="gift-bow" viewBox="0 0 60 34" aria-hidden="true"><path d="M30 26C22 10 6 3 4 13s16 15 26 13zM30 26c8-16 24-23 26-13S40 28 30 26z" fill="currentColor" stroke="rgb(0 0 0 / .22)" stroke-width="1.5"/><circle cx="30" cy="25" r="6" fill="currentColor" stroke="rgb(0 0 0 / .22)" stroke-width="1.5"/></svg>';

function buildCards() {
  $('cards').innerHTML = ALL.map((c, i) => {
    const st = CARD_STYLE[c.id];
    return `<button class="gift" type="button" data-cat="${c.id}" style="--i:${i};--c:${st.c};--c-lid:${st.lid};--rib:${st.rib};--c-icon:${st.icon}" aria-label="${c.name}: ${c.description}">
      <span class="gift-inner">
        <span class="gift-lid"></span>${BOW}
        <span class="gift-box"></span>
        <span class="gift-medal">${icon(c.id)}</span>
        <span class="gift-tag"><strong>${c.name}</strong><small>${c.description}</small></span>
      </span></button>`;
  }).join('');
}

function renderToggles() {
  const m = $('tg-music');
  const s = $('tg-sfx');
  m.innerHTML = icon(settings.music ? 'musicOn' : 'musicOff');
  s.innerHTML = icon(settings.sfx ? 'sfxOn' : 'sfxOff');
  m.setAttribute('aria-pressed', String(settings.music));
  s.setAttribute('aria-pressed', String(settings.sfx));
}

function renderDurations() {
  document.querySelectorAll('.pill').forEach((p) => p.setAttribute('aria-checked', String(Number(p.dataset.sec) === settings.seconds)));
}

// ---------- motion ----------
function startMotion() {
  if (state.listening) return;
  state.listening = true;
  device.onOrientation((beta, gamma) => {
    const elev = elevationDeg(beta, gamma);
    if (elev === null) return;
    const t = performance.now();
    state.lastValid = t;
    state.samples.push({ t, elev });
    while (state.samples.length && state.samples[0].t < t - 1000) state.samples.shift();
    if (state.phase === 'playing' && state.mode === 'tilt' && state.detector) {
      const r = state.detector.update(elev, t < state.lockedUntil);
      if (r) act(r);
    }
  });
}

function fallbackToButtons() {
  setMode('buttons');
  const t = $('nomotion');
  t.hidden = false;
  setTimeout(() => { t.hidden = true; }, 5000);
}

// ---------- round flow ----------
async function chooseCategory(id, el) {
  audio.unlock();
  audio.sfx('select');
  if (!document.fullscreenElement) device.enterFullscreen().then(device.lockLandscape);
  el.classList.add('opening');
  await wait(device.reducedMotion() ? 120 : 650);
  el.classList.remove('opening');
  startRound(id);
}

function startRound(id) {
  state.categoryId = id;
  state.round = createRound((overrideSec ?? settings.seconds) * 1000);
  state.started = false;
  state.score = 0;
  state.item = null;
  state.itemShown = false;
  state.lastSecond = null;
  $('score').textContent = '0';
  $('juego').classList.remove('urgent');
  const c = catById(id);
  $('prep-cat').innerHTML = `${icon(id)}${c.name}`;
  audio.playMusic('juego');
  wakeLock.acquire();
  show('preparacion');
  runPrep();
}

async function runPrep() {
  const token = ++state.prepToken;
  const live = () => token === state.prepToken && state.phase === 'prep';
  state.phase = 'prep';
  const resume = state.started;
  const cd = $('countdown');
  cd.innerHTML = '';
  $('prep-title').textContent = resume ? '¡Seguimos!' : state.mode === 'tilt' ? '¡Ponte el teléfono en la frente!' : '¿Listos?';
  $('prep-sub').textContent = state.mode === 'tilt' ? 'Pantalla hacia tu equipo.' : 'Usa los botones o las flechas del teclado.';
  const portrait = state.mode === 'tilt' && !device.isLandscape();
  $('prep-rotate').hidden = !portrait;
  $('prep-ready').hidden = portrait;

  if (state.mode === 'tilt' && !state.lastValid) {
    const t0 = performance.now();
    while (!state.lastValid && performance.now() - t0 < MOTION_TIMEOUT_MS) {
      await wait(100);
      if (!live()) return;
    }
    if (!state.lastValid) {
      fallbackToButtons();
      $('prep-sub').textContent = 'Usa los botones o las flechas del teclado.';
    }
  }

  for (;;) {
    if (state.mode === 'tilt' && !device.isLandscape()) {
      $('prep-rotate').hidden = false;
      $('prep-ready').hidden = true;
      cd.innerHTML = '';
      while (!device.isLandscape()) { await wait(150); if (!live()) return; }
    }
    $('prep-rotate').hidden = true;
    $('prep-ready').hidden = false;
    await wait(state.mode === 'tilt' ? 1100 : 500);
    if (!live()) return;
    let ok = true;
    for (const n of ['3', '2', '1', '¡YA!']) {
      if (state.mode === 'tilt' && !device.isLandscape()) { ok = false; break; }
      $('prep-ready').hidden = true;
      cd.innerHTML = `<span class="ring"></span><span class="num">${n}</span>`;
      audio.sfx(n === '¡YA!' ? 'go' : 'count');
      await wait(n === '¡YA!' ? 600 : 800);
      if (!live()) return;
    }
    if (ok) break;
  }
  cd.innerHTML = '';
  const now = performance.now();
  state.detector = createTiltDetector(calibrationAngle(state.samples, now));
  state.lockedUntil = 0;
  show('juego');
  if (resume) state.round.resume(now); else { state.round.start(now); state.started = true; }
  state.phase = 'playing';
  if (!resume || !state.itemShown) nextWord(); else fitText($('word'));
  requestAnimationFrame(tick);
}

function nextWord() {
  state.item = deck.draw(state.categoryId);
  state.itemShown = true;
  const c = catById(state.item.categoryId);
  $('game-cat').innerHTML = `${icon(c.id)}${c.name}`;
  const w = $('word');
  w.textContent = state.item.word;
  fitText(w);
  w.classList.remove('enter');
  void w.offsetWidth;
  w.classList.add('enter');
}

function act(kind) {
  const now = performance.now();
  if (state.phase !== 'playing' || now < state.lockedUntil || !state.itemShown) return;
  state.lockedUntil = now + FLASH_MS;
  const ok = kind === 'correct';
  state.round.record(state.item, ok);
  state.itemShown = false;
  audio.sfx(ok ? 'correct' : 'pass');
  device.vibrate(ok ? 60 : [30, 30, 30]);
  const card = $('word-card');
  card.classList.add(ok ? 'out-ok' : 'out-pass');
  const flash = $('flash');
  flash.className = `flash ${ok ? 'ok' : 'pass'}`;
  $('flash-text').innerHTML = ok ? `${icon('check')}¡Correcto!` : `${icon('skip')}¡Paso!`;
  flash.hidden = false;
  if (ok) {
    state.score += 1;
    $('score').textContent = String(state.score);
    starBurst(window.innerWidth / 2, window.innerHeight / 2);
    flyPlusOne($('flash-text'), $('score'));
  } else {
    shake($('flash-text'), 14);
  }
  setTimeout(() => {
    flash.hidden = true;
    card.classList.remove('out-ok', 'out-pass');
    if (state.phase === 'playing') nextWord();
  }, FLASH_MS);
}

function tick() {
  if (state.phase !== 'playing') return;
  const now = performance.now();
  const total = (overrideSec ?? settings.seconds) * 1000;
  const rem = state.round.remainingMs(now);
  $('timer-fill').style.width = `${(rem / total) * 100}%`;
  $('time-text').textContent = formatTime(rem);
  const sec = Math.ceil(rem / 1000);
  if (sec <= 10 && sec > 0 && sec !== state.lastSecond) {
    $('juego').classList.add('urgent');
    audio.sfx('tick');
  }
  state.lastSecond = sec;
  if (state.round.isOver(now)) { endRound(); return; }
  requestAnimationFrame(tick);
}

function pauseGame(msg = '') {
  if (state.phase !== 'playing' && state.phase !== 'prep') return;
  const wasPlaying = state.phase === 'playing';
  state.phase = 'paused';
  state.prepToken++;
  if (wasPlaying || state.started) state.round.pause(performance.now());
  audio.pauseMusic();
  $('pausa-msg').textContent = msg;
  $('pausa').hidden = false;
}

function resumeGame() {
  audio.unlock();
  $('pausa').hidden = true;
  audio.resumeMusic();
  show('preparacion');
  runPrep();
}

async function endRound() {
  if (state.phase === 'over') return;
  state.phase = 'over';
  state.prepToken++;
  $('pausa').hidden = true;
  $('flash').hidden = true;
  $('juego').classList.remove('urgent');
  audio.playMusic(null, 200);
  audio.sfx('timeUp');
  device.vibrate(200);
  const result = state.round.finish(state.itemShown ? state.item : null);
  state.itemShown = false;
  if (state.screen === 'juego') {
    $('timeup').hidden = false;
    await wait(1500);
    $('timeup').hidden = true;
  }
  wakeLock.release();
  showResults(result);
}

async function showResults({ score, results }) {
  const token = ++state.resultsToken;
  const live = () => token === state.resultsToken && state.screen === 'resultados';
  show('resultados');
  audio.playMusic('fiesta', 100);
  const num = $('res-num');
  const { stars, title } = rating(score);
  num.textContent = '0';
  $('res-stars').innerHTML = [0, 1, 2].map(() => icon('star')).join('');
  $('res-title').textContent = '';
  const list = $('res-list');
  list.innerHTML = '';
  fireConfetti($('confetti'));
  audio.sfx('confetti');
  await wait(300);
  if (!live()) return;
  const step = Math.max(40, Math.min(120, 1500 / Math.max(1, score)));
  for (let i = 1; i <= score; i++) {
    num.textContent = String(i);
    audio.sfx('countUp', { step: i });
    await wait(step);
    if (!live()) return;
  }
  pop($('res-num').parentElement);
  const starEls = $('res-stars').querySelectorAll('.icon');
  for (let i = 0; i < stars; i++) {
    starEls[i].classList.add('won');
    pop(starEls[i]);
    audio.sfx('star');
    await wait(260);
    if (!live()) return;
  }
  $('res-title').textContent = title;
  pop($('res-title'));
  results.forEach((r, i) => {
    const li = document.createElement('li');
    li.className = r.correct ? 'ok' : 'miss';
    li.innerHTML = `${icon(r.correct ? 'check' : 'skip')}<span></span>`;
    li.querySelector('span').textContent = r.word;
    li.setAttribute('aria-label', `${r.word}: ${r.correct ? 'correcta' : 'no adivinada'}`);
    list.append(li);
    pop(li, i * 45);
  });
}

// ---------- wiring ----------
function wire() {
  $('btn-jugar').addEventListener('click', async () => {
    audio.unlock().then(() => audio.sfx('tap'));
    const perm = device.requestMotionPermission();
    const fs = device.enterFullscreen();
    state.loading ??= audio.loadMusic().catch(() => {});
    audio.playMusic('menu');
    const p = await perm;
    await fs;
    device.lockLandscape();
    setMode(device.prefersTilt() && p !== 'denied' ? 'tilt' : 'buttons');
    if (device.prefersTilt() && p === 'denied') fallbackToButtons();
    if (state.mode === 'tilt') startMotion();
    show('categorias');
  });

  $('cards').addEventListener('click', (e) => {
    const g = e.target.closest('.gift');
    if (g && state.phase !== 'prep') chooseCategory(g.dataset.cat, g);
  });

  document.querySelector('.durations').addEventListener('click', (e) => {
    const p = e.target.closest('.pill');
    if (!p) return;
    settings.seconds = Number(p.dataset.sec);
    setPref('duration', settings.seconds);
    renderDurations();
    audio.sfx('tap');
  });

  $('tg-music').addEventListener('click', () => {
    audio.unlock();
    settings.music = !settings.music;
    setPref('music', settings.music ? 1 : 0);
    audio.setMusicOn(settings.music);
    renderToggles();
    audio.sfx('tap');
  });
  $('tg-sfx').addEventListener('click', () => {
    audio.unlock();
    settings.sfx = !settings.sfx;
    setPref('sfx', settings.sfx ? 1 : 0);
    audio.setSfxOn(settings.sfx);
    renderToggles();
    audio.sfx('tap');
  });

  $('btn-ok').addEventListener('click', () => act('correct'));
  $('btn-pass').addEventListener('click', () => act('pass'));
  $('btn-pause').addEventListener('click', () => { audio.sfx('tap'); pauseGame(); });
  $('btn-resume').addEventListener('click', () => { audio.sfx('tap'); resumeGame(); });
  $('btn-end').addEventListener('click', () => { audio.sfx('tap'); $('pausa').hidden = true; state.phase = 'playing'; endRound(); });
  $('btn-again').addEventListener('click', () => { audio.unlock(); audio.sfx('tap'); startRound(state.categoryId); });
  $('btn-cats').addEventListener('click', () => { audio.sfx('tap'); state.phase = 'idle'; audio.playMusic('menu'); show('categorias'); });

  document.addEventListener('keydown', (e) => {
    if (state.phase === 'playing' && state.mode === 'buttons') {
      if (['ArrowRight', 'ArrowDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); act('correct'); }
      else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); act('pass'); }
      else if (e.key === 'Escape') pauseGame();
    }
  });

  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
  const checkOrientation = () => {
    if (state.mode === 'tilt' && state.phase === 'playing' && !device.isLandscape()) pauseGame('Gira el teléfono para seguir.');
    if (state.phase === 'playing' && state.itemShown) fitText($('word'));
  };
  window.addEventListener('resize', checkOrientation);
}

function init() {
  $('btn-pass').innerHTML = `${icon('skip')}Pasar`;
  $('btn-ok').innerHTML = `${icon('check')}¡Correcto!`;
  $('btn-pause').innerHTML = icon('pause');
  document.querySelector('.rotate-icon').innerHTML = icon('rotate');
  buildLights();
  buildSnow();
  buildCards();
  renderToggles();
  renderDurations();
  setMode(device.prefersTilt() ? 'tilt' : 'buttons');
  if (device.isIOS() && !device.isStandalone()) $('ios-tip').hidden = false;
  wire();
  if (params.has('sonidos')) {
    show('sonidos');
    $('sonidos').hidden = false;
    showBoard($('sonidos'), audio);
  } else {
    show('inicio');
  }
}

init();
