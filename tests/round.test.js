import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRound, formatTime, rating } from '../js/round.js';

test('remaining time counts down from start', () => {
  const r = createRound(60000);
  r.start(0);
  assert.equal(r.remainingMs(10000), 50000);
  assert.equal(r.isOver(59999), false);
  assert.equal(r.isOver(60000), true);
  assert.equal(r.remainingMs(70000), 0);
});

test('pause freezes the timer and resume continues it', () => {
  const r = createRound(60000);
  r.start(0);
  r.pause(10000);
  assert.equal(r.isPaused, true);
  assert.equal(r.remainingMs(40000), 50000);
  assert.equal(r.isOver(100000), false);
  r.resume(40000);
  assert.equal(r.isPaused, false);
  assert.equal(r.remainingMs(45000), 45000);
});

test('finish scores correct answers and adds the on-screen word as missed', () => {
  const x = { categoryId: 'a', word: 'x' };
  const y = { categoryId: 'a', word: 'y' };
  const z = { categoryId: 'a', word: 'z' };
  const r = createRound(60000);
  r.start(0);
  r.record(x, true);
  r.record(y, false);
  const out = r.finish(z);
  assert.equal(out.score, 1);
  assert.deepEqual(out.results, [
    { ...x, correct: true }, { ...y, correct: false }, { ...z, correct: false },
  ]);
});

test('finish(null) adds nothing', () => {
  const r = createRound(1000);
  r.start(0);
  assert.deepEqual(r.finish(null), { score: 0, results: [] });
});

test('rating gives stars and titles by score', () => {
  assert.deepEqual(rating(0), { stars: 0, title: '¡Duende dormilón!' });
  assert.equal(rating(3).stars, 0);
  assert.deepEqual(rating(4), { stars: 1, title: '¡Duende aprendiz!' });
  assert.deepEqual(rating(11), { stars: 2, title: '¡Reno veloz!' });
  assert.deepEqual(rating(12), { stars: 3, title: '¡Santa legendario!' });
  assert.equal(rating(30).stars, 3);
});

test('formatTime shows m:ss rounded up', () => {
  assert.equal(formatTime(60000), '1:00');
  assert.equal(formatTime(59001), '1:00');
  assert.equal(formatTime(9000), '0:09');
  assert.equal(formatTime(0), '0:00');
});
