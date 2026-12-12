// Browser/device features. Every call is safe on browsers that lack the feature.

export async function enterFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen) return;
  try { await el.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed */ }
}

export async function lockLandscape() {
  try { await screen.orientation?.lock?.('landscape'); } catch { /* not supported or not fullscreen */ }
}

export async function requestMotionPermission() {
  const DOE = window.DeviceOrientationEvent;
  if (!DOE || typeof DOE.requestPermission !== 'function') return 'not-needed';
  try { return (await DOE.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch { return 'denied'; }
}

export function isIOS() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
    || navigator.standalone === true;
}

export function isLandscape() {
  return window.innerWidth > window.innerHeight;
}

export function prefersTilt() {
  return window.matchMedia('(pointer: coarse)').matches;
}

export function onOrientation(cb) {
  const h = (e) => cb(e.beta, e.gamma);
  window.addEventListener('deviceorientation', h);
  return () => window.removeEventListener('deviceorientation', h);
}

export function createWakeLock() {
  let sentinel = null;
  let held = false;
  async function request() {
    try { sentinel = await navigator.wakeLock?.request('screen'); } catch { sentinel = null; }
  }
  document.addEventListener('visibilitychange', () => {
    if (held && document.visibilityState === 'visible') request();
  });
  return {
    async acquire() { held = true; if (!sentinel || sentinel.released) await request(); },
    release() { held = false; sentinel?.release?.().catch(() => {}); sentinel = null; },
  };
}

export function vibrate(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

export function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
