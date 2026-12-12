// Tilt detection from deviceorientation beta/gamma. Pure: no DOM access.
export const TILT = { TRIGGER_DEG: 35, REARM_DEG: 15, CALIBRATION_MS: 300, CALIBRATION_CLAMP_DEG: 30 };

const RAD = Math.PI / 180;

// Elevation of the screen normal in degrees: +90 face up, 0 vertical, -90 face down.
// cos(beta)·cos(gamma) is continuous where gamma wraps at ±90 (phone upright in landscape)
// and does not depend on which landscape side is up.
export function elevationDeg(beta, gamma) {
  if (beta == null || gamma == null || Number.isNaN(beta) || Number.isNaN(gamma)) return null;
  const e = Math.cos(beta * RAD) * Math.cos(gamma * RAD);
  return Math.asin(Math.max(-1, Math.min(1, e))) / RAD;
}

export function calibrationAngle(samples, nowMs) {
  const recent = samples.filter((s) => s.t >= nowMs - TILT.CALIBRATION_MS);
  if (recent.length === 0) return 0;
  const mean = recent.reduce((sum, s) => sum + s.elev, 0) / recent.length;
  const c = TILT.CALIBRATION_CLAMP_DEG;
  return Math.max(-c, Math.min(c, mean));
}

export function createTiltDetector(a0) {
  let armed = true;
  return {
    update(elev, locked = false) {
      const delta = elev - a0;
      if (Math.abs(delta) < TILT.REARM_DEG) armed = true;
      if (!armed || locked) return null;
      if (delta <= -TILT.TRIGGER_DEG) { armed = false; return 'correct'; }
      if (delta >= TILT.TRIGGER_DEG) { armed = false; return 'pass'; }
      return null;
    },
  };
}
