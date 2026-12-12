// Text helpers shared by the word data tests and the deck.
export function normalize(s) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¡!¿?.,'"’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
