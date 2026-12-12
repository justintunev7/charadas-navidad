// Hidden sound board (?sonidos): one button per music track and per sound effect.
import { SFX_NAMES } from './sfx.js';

export function showBoard(root, audio) {
  root.hidden = false;
  root.innerHTML = `
    <h1>Sonidos</h1>
    <p><button class="btn" data-unlock>🔊 Activar sonido</button></p>
    <h2>Música</h2>
    <div class="board-row">
      ${['menu', 'juego', 'fiesta'].map((t) => `<button class="btn" data-music="${t}">${t}</button>`).join('')}
      <button class="btn" data-music="">⏹ parar</button>
    </div>
    <h2>Efectos</h2>
    <div class="board-row">
      ${SFX_NAMES.map((n) => `<button class="btn" data-sfx="${n}">${n}</button>`).join('')}
    </div>`;
  let loading = null;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    audio.unlock();
    loading ??= audio.loadMusic();
    if ('music' in b.dataset) loading.then(() => audio.playMusic(b.dataset.music || null));
    if ('sfx' in b.dataset) {
      if (b.dataset.sfx === 'countUp') [0, 1, 2, 3, 4].forEach((s, i) => setTimeout(() => audio.sfx('countUp', { step: s }), i * 120));
      else audio.sfx(b.dataset.sfx);
    }
  });
}
