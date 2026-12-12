import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TILT, elevationDeg, calibrationAngle, createTiltDetector } from '../js/tilt.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} !≈ ${b}`);

test('TILT constants match the spec', () => {
  assert.deepEqual(TILT, { TRIGGER_DEG: 35, REARM_DEG: 15, CALIBRATION_MS: 300, CALIBRATION_CLAMP_DEG: 30 });
});

test('elevationDeg gives the screen-normal elevation', () => {
  near(elevationDeg(0, 0), 90, 'flat face up');
  near(elevationDeg(90, 0), 0, 'portrait upright');
  near(elevationDeg(0, 90), 0, 'landscape upright');
  near(elevationDeg(0, -90), 0, 'landscape other side');
  near(elevationDeg(180, 0), -90, 'face down');
  near(elevationDeg(130, 0), -40);
  near(elevationDeg(50, 0), 40);
});

test('elevationDeg is continuous across the gamma wrap', () => {
  near(elevationDeg(160, -88), elevationDeg(20, 92));
});

test('elevationDeg returns null for missing data', () => {
  assert.equal(elevationDeg(null, null), null);
  assert.equal(elevationDeg(10, NaN), null);
});

test('calibrationAngle averages the last 300 ms and clamps', () => {
  near(calibrationAngle([{ t: 0, elev: 50 }, { t: 800, elev: 4 }, { t: 900, elev: 6 }], 1000), 5);
  near(calibrationAngle([{ t: 900, elev: 50 }, { t: 950, elev: 50 }], 1000), 30);
  near(calibrationAngle([{ t: 900, elev: -50 }], 1000), -30);
  assert.equal(calibrationAngle([], 1000), 0);
});

test('detector triggers correct at -35 and re-arms only at neutral', () => {
  const d = createTiltDetector(0);
  assert.equal(d.update(-10), null);
  assert.equal(d.update(-34.9), null);
  assert.equal(d.update(-35), 'correct');
  assert.equal(d.update(-40), null);
  assert.equal(d.update(-20), null);
  assert.equal(d.update(-10), null);
  assert.equal(d.update(-36), 'correct');
  assert.equal(d.update(0), null);
  assert.equal(d.update(35), 'pass');
});

test('detector measures from the calibrated angle', () => {
  assert.equal(createTiltDetector(20).update(-15), 'correct');
});

test('holding the tilt through the flash scores once', () => {
  const d = createTiltDetector(0);
  assert.equal(d.update(-40), 'correct');
  for (let i = 0; i < 5; i++) assert.equal(d.update(-40, true), null);
  assert.equal(d.update(-40), null);
});

test('a tilt made during the flash after neutral counts when the flash ends', () => {
  const d = createTiltDetector(0);
  assert.equal(d.update(-40), 'correct');
  assert.equal(d.update(0, true), null);
  assert.equal(d.update(-40, true), null);
  assert.equal(d.update(-40, false), 'correct');
});
