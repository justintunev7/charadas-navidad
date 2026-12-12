// Round timer and results. Pure: callers pass time values (performance.now()).
export function createRound(durationMs) {
  let deadline = 0;
  let pausedRemaining = null;
  const results = [];
  return {
    start(now) { deadline = now + durationMs; pausedRemaining = null; },
    pause(now) { if (pausedRemaining === null) pausedRemaining = Math.max(0, deadline - now); },
    resume(now) { if (pausedRemaining !== null) { deadline = now + pausedRemaining; pausedRemaining = null; } },
    get isPaused() { return pausedRemaining !== null; },
    remainingMs(now) { return pausedRemaining ?? Math.max(0, deadline - now); },
    isOver(now) { return this.remainingMs(now) <= 0; },
    record(item, correct) { results.push({ ...item, correct }); },
    finish(onScreen) {
      if (onScreen) results.push({ ...onScreen, correct: false });
      return { score: results.filter((r) => r.correct).length, results: [...results] };
    },
  };
}

export function formatTime(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const RATINGS = [
  { min: 12, stars: 3, title: '¡Santa legendario!' },
  { min: 8, stars: 2, title: '¡Reno veloz!' },
  { min: 4, stars: 1, title: '¡Duende aprendiz!' },
  { min: 0, stars: 0, title: '¡Duende dormilón!' },
];

export function rating(score) {
  const r = RATINGS.find((x) => score >= x.min);
  return { stars: r.stars, title: r.title };
}
