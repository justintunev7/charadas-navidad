// Authored icons: 24×24, 2.2 stroke, round joins, currentColor.
const P = {
  // categories
  nacimiento: '<path d="M12 2.8l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z"/>',
  tradiciones: '<path d="M6.5 21h11"/><rect x="8.5" y="10.5" width="7" height="10.5" rx="1.5"/><path d="M12 10.5V8.6"/><path d="M12 2.6c2 2.1 2.6 3.6 0 6-2.6-2.4-2-3.9 0-6z"/>',
  comida: '<path d="M4 11h13v3a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z"/><path d="M17 12h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 4.5c-.8 1.2.8 2-.1 3.4M12 4.5c-.8 1.2.8 2-.1 3.4"/>',
  villancicos: '<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/><path d="M9 9.5l10-2"/>',
  personajes: '<path d="M3.5 18.5h15.5a1.5 1.5 0 0 1 0 3H3.5a1.5 1.5 0 0 1 0-3z"/><path d="M5 18.5C6 11 9 5 14 4.5c3 0 4.5 2.5 5 6"/><circle cx="19.6" cy="12.6" r="2"/>',
  acciones: '<path d="M4 4.5c5-1.5 11-1.5 16 0v6.5c0 5-3.6 8.8-8 9.5-4.4-.7-8-4.5-8-9.5z"/><path d="M8 9.5c.8-.7 1.8-.7 2.5 0M13.5 9.5c.8-.7 1.8-.7 2.5 0"/><path d="M8.5 14c2 2.2 5 2.2 7 0"/>',
  mezcla: '<rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 6.5h19V9h-19z"/><path d="M12 6.5v14"/><path d="M12 6.5C10.5 3 7 2.8 7 5s3 1.5 5 1.5c2 0 5 .7 5-1.5s-3.5-2-5 1.5z"/>',
  // controls
  musicOn: '<path d="M9 18V5.5l10-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  musicOff: '<path d="M9 18V9M9 5.5l10-2V12"/><circle cx="6.5" cy="18" r="2.5"/><path d="M3 3l18 18"/>',
  sfxOn: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  sfxOff: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>',
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  skip: '<path d="M5 17c0-6 4-9.5 9.5-9.5H19"/><path d="M15.5 4l3.5 3.5-3.5 3.5"/>',
  back: '<path d="M14.5 5l-7 7 7 7"/>',
  rotate: '<rect x="7" y="2.5" width="10" height="16" rx="2" transform="rotate(-90 12 12)"/><path d="M4 8.5V6a2 2 0 0 1 2-2h2.5"/><path d="M6.5 2l2 2-2 2"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  star: '<path d="M12 2.8l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6-4.5-4.2 6.1-.7z"/>',
};

export function icon(name, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`;
}
