import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeck } from '../js/deck.js';

const CATS = [
  { id: 'a', words: ['uno', 'dos', 'tres'] },
  { id: 'b', words: ['cuatro', 'cinco'] },
];

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('draws every word of a category without repeats', () => {
  const deck = createDeck({ categories: CATS, storage: fakeStorage() });
  const words = [1, 2, 3].map(() => deck.draw('a').word).sort();
  assert.deepEqual(words, ['dos', 'tres', 'uno']);
});

test('used words persist across deck instances', () => {
  const storage = fakeStorage();
  const d1 = createDeck({ categories: CATS, storage });
  const used = [d1.draw('a').word, d1.draw('a').word];
  const d2 = createDeck({ categories: CATS, storage });
  const third = d2.draw('a').word;
  assert.ok(!used.includes(third));
  assert.deepEqual([...used, third].sort(), ['dos', 'tres', 'uno']);
});

test('after exhaustion the deck restarts without repeating the last word', () => {
  const deck = createDeck({ categories: CATS, storage: fakeStorage(), random: () => 0 });
  const drawn = [1, 2, 3].map(() => deck.draw('a').word);
  const fourth = deck.draw('a').word;
  assert.notEqual(fourth, drawn[2]);
});

test('mezcla draws a pair and marks it used in its own category', () => {
  const storage = fakeStorage();
  const deck = createDeck({ categories: CATS, storage, random: () => 0.99 });
  assert.deepEqual(deck.draw('mezcla'), { categoryId: 'b', word: 'cinco' });
  assert.ok(JSON.parse(storage.getItem('charadas.v1.used.b')).includes('cinco'));
});

test('mezcla covers all pairs, then keeps drawing', () => {
  const deck = createDeck({ categories: CATS, storage: fakeStorage() });
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    const p = deck.draw('mezcla');
    seen.add(`${p.categoryId}:${p.word}`);
  }
  assert.equal(seen.size, 5);
  const sixth = deck.draw('mezcla');
  assert.ok(sixth && typeof sixth.word === 'string');
});

test('storage that throws falls back to memory', () => {
  const boom = () => { throw new Error('denied'); };
  const deck = createDeck({ categories: CATS, storage: { getItem: boom, setItem: boom, removeItem: boom } });
  const words = [1, 2, 3].map(() => deck.draw('a').word);
  assert.equal(new Set(words).size, 3);
});

test('bad JSON in storage counts as no used words', () => {
  const storage = fakeStorage();
  storage.setItem('charadas.v1.used.a', '{bad json');
  const deck = createDeck({ categories: CATS, storage });
  const p = deck.draw('a');
  assert.equal(p.categoryId, 'a');
  assert.ok(CATS[0].words.includes(p.word));
});
