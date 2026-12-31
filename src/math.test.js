import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASTEROID_BELT,
  CAMERA_PRESETS,
  LIGHTING_MOODS,
  PLANET_DEFS,
  SUN_DATA,
  TOUR_DWELL_SECONDS,
  TOUR_ORDER,
  VIEW_CARDS,
  clampSpeed,
  computeCanvasSize,
  computeFocusOffset,
  computeOrbitPosition,
  computeOrbitWaveGlow,
  computePulseState,
  computeTransitionFov,
  createSeededRng,
  damp,
  easeInOutCubic,
  evaluateBezierArc,
  getAdjacentBodyId,
  getBodyById,
} from './math.js';

test('damp converges monotonically toward target and handles zero dt', () => {
  assert.equal(damp(10, 20, 5, 0), 10);
  const step1 = damp(0, 10, 4, 0.1);
  const step2 = damp(step1, 10, 4, 0.1);
  assert.ok(step1 > 0 && step1 < 10);
  assert.ok(step2 > step1 && step2 < 10);
  assert.ok(Math.abs(damp(0, 10, 100, 0.2) - 10) < 0.001);
});

test('computeOrbitPosition expands radius when exploded', () => {
  const orbit = PLANET_DEFS[2]; // Earth
  const base = computeOrbitPosition(orbit, 1.5, 0);
  const expanded = computeOrbitPosition(orbit, 1.5, 1);
  const baseDist = Math.hypot(base[0], base[2]);
  const expDist = Math.hypot(expanded[0], expanded[2]);
  assert.ok(expDist > baseDist);
});

test('asteroid belt sits cleanly between Mars and Jupiter orbits', () => {
  const mars = getBodyById('mars');
  const jupiter = getBodyById('jupiter');
  assert.ok(mars && jupiter);
  assert.ok(ASTEROID_BELT.innerRadius > mars.radius);
  assert.ok(ASTEROID_BELT.outerRadius < jupiter.radius);
  assert.ok(ASTEROID_BELT.count >= 1000);
});

test('tour helpers cycle seamlessly through Sun and all 8 planets', () => {
  assert.equal(TOUR_ORDER.length, 9);
  assert.equal(getAdjacentBodyId('sun', 1), 'mercury');
  assert.equal(getAdjacentBodyId('sun', -1), 'neptune');
  assert.equal(getAdjacentBodyId('neptune', 1), 'sun');
  assert.equal(getBodyById('sun')?.name, SUN_DATA.name);
  assert.equal(getBodyById('saturn')?.name, 'Saturn');
  assert.equal(getBodyById('pluto'), null);
});

test('computeFocusOffset scales framing generously for Saturn and Sun', () => {
  const merc = computeFocusOffset(0.42, 'mercury');
  const sat = computeFocusOffset(1.38, 'saturn');
  assert.ok(Math.hypot(...sat) > Math.hypot(...merc));
});

test('clampSpeed restricts values to 0.0..3.0 at 0.1 resolution', () => {
  assert.equal(clampSpeed(-2), 0);
  assert.equal(clampSpeed(1.26), 1.3);
  assert.equal(clampSpeed(9.9), 3);
  assert.equal(clampSpeed(Number.NaN), 1);
});

test('computeCanvasSize reserves header, footer, and optional side panel', () => {
  assert.deepEqual(computeCanvasSize(1440, 900, 49, 49, 0), { width: 1440, height: 796 });
  assert.deepEqual(computeCanvasSize(1440, 900, 49, 49, 280), { width: 1160, height: 796 });
  assert.deepEqual(computeCanvasSize(120, 180, 100, 100, 0), { width: 200, height: 200 });
});

test('createSeededRng is deterministic for the same seed', () => {
  const a = createSeededRng(42);
  const b = createSeededRng(42);
  assert.equal(a(), b());
  assert.equal(a(), b());
  assert.equal(a(), b());
});

test('presets, moods, and planet facts expose expected keys', () => {
  assert.ok(CAMERA_PRESETS.overview && CAMERA_PRESETS.inner && CAMERA_PRESETS.outer);
  assert.ok(LIGHTING_MOODS.twilight && LIGHTING_MOODS.dawn && LIGHTING_MOODS.golden && LIGHTING_MOODS.midnight);
  assert.equal(PLANET_DEFS.length, 8);
  for (const p of PLANET_DEFS) {
    assert.ok(p.facts.distance && p.facts.diameter && p.facts.period && p.facts.note);
  }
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

test('TOUR_DWELL_SECONDS stays between 3 and 4 seconds and VIEW_CARDS expose full info', () => {
  assert.ok(TOUR_DWELL_SECONDS >= 3.0 && TOUR_DWELL_SECONDS <= 4.0);
  for (const key of ['overview', 'inner', 'outer']) {
    const card = VIEW_CARDS[key];
    assert.ok(card && card.name && card.summary && card.facts.note);
  }
});

test('computeOrbitWaveGlow ripples sequentially inside the targeted zone', () => {
  assert.ok(computeOrbitWaveGlow(0, 0.45, 'inner') > 0.7);
  assert.equal(computeOrbitWaveGlow(5, 0.45, 'inner'), 0);
  assert.equal(computeOrbitWaveGlow(1, 0.45, 'outer'), 0);
  assert.ok(computeOrbitWaveGlow(4, 0.45, 'outer') > 0.7);
  assert.ok(computeOrbitWaveGlow(7, 1.4, 'all') > 0.7);
});

