import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAMERA_PRESETS,
  LIGHTING_MOODS,
  PLANET_DEFS,
  clampSpeed,
  computeCanvasSize,
  computeOrbitPosition,
  computePulseState,
  computeRingExplodeOffset,
  computeTransitionFov,
  computeWingFlap,
  createSeededRng,
  damp,
  easeInOutCubic,
  evaluateBezierArc,
} from './math.js';

test('damp converges monotonically toward target and handles zero dt', () => {
  assert.equal(damp(10, 20, 5, 0), 10);
  const step1 = damp(0, 10, 4, 0.1);
  const step2 = damp(step1, 10, 4, 0.1);
  assert.ok(step1 > 0 && step1 < 10);
  assert.ok(step2 > step1 && step2 < 10);
  assert.ok(Math.abs(damp(0, 10, 100, 0.2) - 10) < 0.001);
});

test('computeOrbitPosition expands radius and lifts when exploded', () => {
  const orbit = PLANET_DEFS[1];
  const base = computeOrbitPosition(orbit, 1.5, 0);
  const expanded = computeOrbitPosition(orbit, 1.5, 1);
  const baseDist = Math.hypot(base[0], base[2]);
  const expDist = Math.hypot(expanded[0], expanded[2]);
  assert.ok(expDist > baseDist);
  assert.ok(expanded[1] > base[1]);
});

test('computeRingExplodeOffset centers rings symmetrically', () => {
  assert.equal(computeRingExplodeOffset(0, 4, 0), 0);
  const r0 = computeRingExplodeOffset(0, 4, 1);
  const r3 = computeRingExplodeOffset(3, 4, 1);
  assert.ok(Math.abs(r0 + r3) < 1e-9);
  assert.ok(r3 > r0);
});

test('computeWingFlap stays bounded and periodic', () => {
  for (let i = 0; i < 40; i += 1) {
    const angle = computeWingFlap(i * 0.25, 4.2, 0.7);
    assert.ok(angle >= -0.65 && angle <= 0.65);
  }
});

test('clampSpeed restricts values to 0.0..3.0 at 0.1 resolution', () => {
  assert.equal(clampSpeed(-2), 0);
  assert.equal(clampSpeed(1.26), 1.3);
  assert.equal(clampSpeed(9.9), 3);
  assert.equal(clampSpeed(Number.NaN), 1);
});

test('computeCanvasSize reserves header and footer without going below minimum', () => {
  assert.deepEqual(computeCanvasSize(1440, 900, 48, 44), {width: 1440, height: 804});
  assert.deepEqual(computeCanvasSize(120, 180, 100, 100), {width: 200, height: 200});
});

test('createSeededRng is deterministic for the same seed', () => {
  const a = createSeededRng(42);
  const b = createSeededRng(42);
  assert.equal(a(), b());
  assert.equal(a(), b());
  assert.equal(a(), b());
});

test('presets and moods expose expected keys', () => {
  assert.ok(CAMERA_PRESETS.overview && CAMERA_PRESETS.core);
  assert.ok(LIGHTING_MOODS.twilight && LIGHTING_MOODS.dawn && LIGHTING_MOODS.golden && LIGHTING_MOODS.midnight);
  assert.equal(PLANET_DEFS.length, 8);
  assert.equal(PLANET_DEFS[0].id, 'mercury');
  assert.equal(PLANET_DEFS[7].id, 'neptune');
});

test('easeInOutCubic hits endpoints and mid-point cleanly', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.ok(easeInOutCubic(0.25) < 0.25);
});

test('evaluateBezierArc arcs smoothly through lifted control point', () => {
  const start = [0, 0, 0];
  const control = [5, 10, 0];
  const end = [10, 0, 0];
  assert.deepEqual(evaluateBezierArc(start, control, end, 0), start);
  assert.deepEqual(evaluateBezierArc(start, control, end, 1), end);
  const mid = evaluateBezierArc(start, control, end, 0.5);
  assert.equal(mid[0], 5);
  assert.equal(mid[1], 5);
});

test('computeTransitionFov peaks at midpoint and returns to base at ends', () => {
  assert.equal(computeTransitionFov(44, 10, 0), 44);
  assert.equal(computeTransitionFov(44, 10, 0.5), 54);
  assert.ok(Math.abs(computeTransitionFov(44, 10, 1) - 44) < 1e-9);
});

test('computePulseState grows and fades out over duration', () => {
  const early = computePulseState(0.2, 1.5);
  const late = computePulseState(1.2, 1.5);
  const done = computePulseState(1.6, 1.5);
  assert.equal(early.active, true);
  assert.ok(late.scale > early.scale);
  assert.ok(late.opacity < early.opacity);
  assert.equal(done.active, false);
  assert.equal(done.opacity, 0);
});
