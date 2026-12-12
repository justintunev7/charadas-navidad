import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../js/text.js';
import { CATEGORIES, MIX } from '../js/words.js';

test('normalize strips accents, punctuation, case, extra spaces', () => {
  assert.equal(normalize('¡Los Peces en el Río!'), 'los peces en el rio');
  assert.equal(normalize("pa' las  doce"), 'pa las doce');
});

test('categories are in the planned order', () => {
  assert.deepEqual(CATEGORIES.map((c) => c.id),
    ['nacimiento', 'comida', 'villancicos', 'personajes', 'acciones']);
});

for (const c of CATEGORIES) {
  test(`category ${c.id} has enough clean, unique words`, () => {
    const min = c.id === 'villancicos' ? 15 : 20;
    assert.ok(c.words.length >= min, `${c.id}: ${c.words.length} < ${min}`);
    for (const w of c.words) {
      assert.equal(typeof w, 'string');
      assert.ok(w.length > 0 && w === w.trim(), `bad word: "${w}"`);
    }
    const seen = new Map();
    for (const w of c.words) {
      const k = normalize(w);
      assert.ok(!seen.has(k), `duplicate in ${c.id}: "${w}" vs "${seen.get(k)}"`);
      seen.set(k, w);
    }
  });

  test(`category ${c.id} has name, emoji, description`, () => {
    assert.ok(c.name && c.emoji && c.description);
  });
}

test('no word refers to alcohol (game is for kids)', () => {
  const bad = /sabajon|sidra|\bron\b|brind|parranda|aguardiente|vino\b|cerveza/;
  const hits = CATEGORIES.flatMap((c) => c.words).filter((w) => bad.test(normalize(w)));
  assert.deepEqual(hits, []);
});

test('MIX is the mezcla category', () => {
  assert.equal(MIX.id, 'mezcla');
  assert.ok(MIX.name && MIX.emoji && MIX.description);
});
