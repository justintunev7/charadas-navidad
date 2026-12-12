// Word deck: random words without repeats, remembered in localStorage across reloads.
// Pure apart from the injected storage; every storage call is guarded, memory is the fallback.
const KEY = (id) => `charadas.v1.used.${id}`;
export const MIX_ID = 'mezcla';

export function createDeck({ categories, storage, random = Math.random }) {
  const used = new Map(); // categoryId -> Set of words (memory is the source of truth once loaded)
  let last = null; // last drawn { categoryId, word }

  function usedSet(id) {
    if (!used.has(id)) {
      let list = [];
      try {
        const parsed = JSON.parse(storage.getItem(KEY(id)) ?? '[]');
        if (Array.isArray(parsed)) list = parsed;
      } catch { /* bad JSON or storage unavailable: start empty */ }
      used.set(id, new Set(list));
    }
    return used.get(id);
  }

  function save(id) {
    try { storage.setItem(KEY(id), JSON.stringify([...usedSet(id)])); } catch { /* memory only */ }
  }

  function clear(id) {
    used.set(id, new Set());
    try { storage.removeItem(KEY(id)); } catch { /* memory only */ }
  }

  function unusedPairs(cats) {
    const pool = [];
    for (const c of cats) {
      const u = usedSet(c.id);
      for (const word of c.words) if (!u.has(word)) pool.push({ categoryId: c.id, word });
    }
    return pool;
  }

  function draw(categoryId) {
    const cats = categoryId === MIX_ID ? categories : categories.filter((c) => c.id === categoryId);
    if (cats.length === 0) throw new Error(`Unknown category: ${categoryId}`);
    let pool = unusedPairs(cats);
    if (pool.length === 0) {
      cats.forEach((c) => clear(c.id));
      pool = unusedPairs(cats);
      if (last && pool.length > 1) {
        pool = pool.filter((p) => !(p.categoryId === last.categoryId && p.word === last.word));
      }
    }
    const pick = pool[Math.floor(random() * pool.length)];
    usedSet(pick.categoryId).add(pick.word);
    save(pick.categoryId);
    last = pick;
    return { categoryId: pick.categoryId, word: pick.word };
  }

  return { draw };
}
