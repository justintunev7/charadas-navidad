// Small game effects with the Web Animations API.
import { reducedMotion } from './device.js';
import { icon } from './icons.js';

const layer = () => document.getElementById('fx');
const center = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

export function starBurst(x, y, n = 10) {
  if (reducedMotion()) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = 'burst-star';
    s.innerHTML = icon('star');
    s.style.left = `${x}px`;
    s.style.top = `${y}px`;
    layer().append(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = 90 + Math.random() * 110;
    s.animate([
      { transform: 'translate(-50%, -50%) scale(0.2) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(1) rotate(${180 + Math.random() * 180}deg)`, opacity: 0 },
    ], { duration: 650 + Math.random() * 200, easing: 'cubic-bezier(.16,1,.3,1)' }).finished.then(() => s.remove());
  }
}

export function flyPlusOne(fromEl, toEl) {
  const bump = () => toEl.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.35) rotate(-6deg)' }, { transform: 'scale(1)' }],
    { duration: 380, easing: 'cubic-bezier(.34,1.56,.64,1)' },
  );
  if (reducedMotion()) return;
  const a = center(fromEl);
  const b = center(toEl);
  const p = document.createElement('span');
  p.className = 'plus-one';
  p.textContent = '+1';
  p.style.left = `${a.x}px`;
  p.style.top = `${a.y}px`;
  layer().append(p);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  p.animate([
    { transform: 'translate(-50%, -50%) scale(0.4)', opacity: 0 },
    { transform: `translate(calc(-50% + ${dx * 0.3}px), calc(-50% + ${dy * 0.3 - 80}px)) scale(1.6)`, opacity: 1, offset: 0.35 },
    { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.6)`, opacity: 0.9 },
  ], { duration: 700, easing: 'cubic-bezier(.5,0,.3,1)' }).finished.then(() => { p.remove(); bump(); });
}

export function shake(el, strength = 8) {
  if (reducedMotion()) return;
  const k = [0, -1, 1, -0.8, 0.8, -0.4, 0.4, 0].map((f) => ({ transform: `translateX(${f * strength}px) rotate(${f * strength * 0.25}deg)` }));
  el.animate(k, { duration: 420, easing: 'ease-out' });
}

export function pop(el, delay = 0) {
  if (reducedMotion()) { el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay, fill: 'backwards' }); return; }
  el.animate([
    { transform: 'scale(0.3) rotate(-8deg)', opacity: 0 },
    { transform: 'scale(1.12) rotate(2deg)', opacity: 1, offset: 0.65 },
    { transform: 'scale(1) rotate(0deg)', opacity: 1 },
  ], { duration: 420, delay, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'backwards' });
}

// Shrink the font until the text fits its box. The element needs a fixed box and overflow hidden.
export function fitText(el, { max, min = 28 } = {}) {
  const box = el.getBoundingClientRect();
  let size = max ?? Math.floor(Math.min(box.height * 0.62, box.width * 0.2));
  el.style.fontSize = `${size}px`;
  while (size > min && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) {
    size -= 2;
    el.style.fontSize = `${size}px`;
  }
  return size;
}
