// Confetti cannon on a canvas: two bursts from the bottom corners.
import { reducedMotion } from './device.js';

const COLORS = ['#e3263b', '#1fa463', '#ffc93c', '#fffaf0', '#9fdcff', '#a3122a'];

export function fireConfetti(canvas, { count = 160, durationMs = 2500 } = {}) {
  if (reducedMotion()) return Promise.resolve();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const parts = Array.from({ length: count }, (_, i) => {
    const left = i % 2 === 0;
    const angle = (left ? -60 : -120) + (Math.random() - 0.5) * 40;
    const speed = (0.9 + Math.random() * 0.7) * Math.max(h, 400) * 1.5;
    return {
      x: left ? w * 0.05 : w * 0.95, y: h + 10,
      vx: Math.cos(angle * Math.PI / 180) * speed, vy: Math.sin(angle * Math.PI / 180) * speed,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
      size: 6 + Math.random() * 7, color: COLORS[i % COLORS.length], round: Math.random() < 0.3,
      delay: Math.random() * 180,
    };
  });
  return new Promise((resolve) => {
    const t0 = performance.now();
    let last = t0;
    function frame(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      g.clearRect(0, 0, w, h);
      const life = now - t0;
      for (const p of parts) {
        if (life < p.delay) continue;
        p.vy += 1400 * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        g.save();
        g.globalAlpha = Math.max(0, 1 - Math.max(0, life - durationMs * 0.7) / (durationMs * 0.3));
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = p.color;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.size / 2, 0, Math.PI * 2); g.fill(); }
        else g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + Math.abs(Math.sin(p.rot))));
        g.restore();
      }
      if (life < durationMs) requestAnimationFrame(frame);
      else { g.clearRect(0, 0, w, h); resolve(); }
    }
    requestAnimationFrame(frame);
  });
}
