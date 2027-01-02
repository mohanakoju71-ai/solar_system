import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ASTEROID_BELT,
  BODY_SOUND_PROFILES,
  CAMERA_PRESETS,
  EXTRA_BODIES,
  KUIPER_BELT,
  LIGHTING_MOODS,
  PLANET_DEFS,
  SUN_DATA,
  TOUR_DWELL_SECONDS,
  TOUR_ORDER,
  TIME_TRAVEL,
  VIEW_CARDS,
  JUPITER_MOONS,
  SATURN_MOONS,
  buildNarrationScript,
  clampSpeed,
  computeCanvasSize,
  computeCometChasePose,
  computeCometPosition,
  computeCompareMetrics,
  computeEpochYear,
  computeFocusOffset,
  computeLightTravelInfo,
  computeOrbitPosition,
  computeOrbitWaveGlow,
  computePulseState,
  computeRadarPoint,
  computeTransitionFov,
  createSeededRng,
  damp,
  easeInOutCubic,
  evaluateBezierArc,
  findAlignmentSimTime,
  formatLightTime,
  getAdjacentBodyId,
  getBodyById,
  yearOffsetToSimTime,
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
  const orbit = PLANET_DEFS[2];
  const base = computeOrbitPosition(orbit, 1.5, 0);
  const expanded = computeOrbitPosition(orbit, 1.5, 1);
  assert.ok(Math.hypot(expanded[0], expanded[2]) > Math.hypot(base[0], base[2]));
});

test('asteroid and Kuiper belts sit in their exact Solar System zones', () => {
  const mars = getBodyById('mars');
  const jupiter = getBodyById('jupiter');
  const neptune = getBodyById('neptune');
  assert.ok(mars && jupiter && neptune);
  assert.ok(ASTEROID_BELT.innerRadius > mars.radius && ASTEROID_BELT.outerRadius < jupiter.radius);
  assert.ok(KUIPER_BELT.innerRadius > neptune.radius && KUIPER_BELT.count >= 800);
});

test('extra bodies include Ceres, Pluto, Comet Halley, and Voyager 1 with sound profiles', () => {
  assert.equal(EXTRA_BODIES.length, 4);
  for (const id of TOUR_ORDER) {
    assert.ok(getBodyById(id), `missing body ${id}`);
    assert.ok(BODY_SOUND_PROFILES[id], `missing sound profile ${id}`);
  }
  assert.equal(getAdjacentBodyId('sun', -1), 'voyager');
  assert.equal(getAdjacentBodyId('voyager', 1), 'sun');
});

test('computeCometPosition stays on eccentric ellipse with varied distance from Sun', () => {
  const comet = getBodyById('comet');
  const p0 = computeCometPosition(comet, 0, 0);
  const pHalf = computeCometPosition(comet, Math.PI / comet.speed, 0);
  const d0 = Math.hypot(...p0);
  const dHalf = Math.hypot(...pHalf);
  assert.ok(Math.abs(d0 - dHalf) > 10);
});

test('computeCompareMetrics calculates size ratio and clamped proportional radii', () => {
  const earth = getBodyById('earth');
  const jupiter = getBodyById('jupiter');
  const m = computeCompareMetrics(earth, jupiter);
  assert.equal(m.largerName, 'Jupiter');
  assert.ok(m.ratioText.includes('11.0'));
  assert.ok(m.radB > m.radA && m.radB <= 30 && m.radA >= 5);
});

test('computeFocusOffset frames Saturn, Comet, and Voyager appropriately', () => {
  const merc = computeFocusOffset(0.42, 'mercury');
  const sat = computeFocusOffset(1.38, 'saturn');
  assert.ok(Math.hypot(...sat) > Math.hypot(...merc));
  assert.ok(Math.hypot(...computeFocusOffset(0.48, 'voyager')) < Math.hypot(...sat));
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
  assert.equal(SUN_DATA.id, 'sun');
});

test('easeInOutCubic, evaluateBezierArc, computeTransitionFov, and computePulseState behave cleanly', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(1), 1);
  assert.deepEqual(evaluateBezierArc([0, 0, 0], [5, 10, 0], [10, 0, 0], 0.5), [5, 5, 0]);
  assert.equal(computeTransitionFov(44, 10, 0.5), 54);
  assert.equal(computePulseState(1.6, 1.5).active, false);
});

test('TOUR_DWELL_SECONDS stays between 3 and 4 seconds and computeOrbitWaveGlow targets zones', () => {
  assert.ok(TOUR_DWELL_SECONDS >= 3.0 && TOUR_DWELL_SECONDS <= 4.0);
  for (const key of ['overview', 'inner', 'outer']) assert.ok(VIEW_CARDS[key]?.name);
  assert.ok(computeOrbitWaveGlow(0, 0.45, 'inner') > 0.7);
  assert.equal(computeOrbitWaveGlow(5, 0.45, 'inner'), 0);
  assert.ok(computeOrbitWaveGlow(4, 0.45, 'outer') > 0.7);
});

test('time travel epoch helpers clamp offsets and roundtrip cleanly', () => {
  assert.equal(computeEpochYear(0), TIME_TRAVEL.baseYear);
  assert.equal(computeEpochYear(yearOffsetToSimTime(10)), TIME_TRAVEL.baseYear + 10);
  assert.equal(computeEpochYear(yearOffsetToSimTime(-99)), TIME_TRAVEL.baseYear + TIME_TRAVEL.minOffsetYears);
  assert.equal(computeEpochYear(yearOffsetToSimTime(99)), TIME_TRAVEL.baseYear + TIME_TRAVEL.maxOffsetYears);
});

test('computeCometChasePose rides behind comet facing inward toward Sun and builds narration', () => {
  const cometPos = [20, 1, 0];
  const pose = computeCometChasePose(cometPos, 0);
  assert.ok(pose.position[0] > cometPos[0], 'chase camera sits behind comet along outer tail vector');
  assert.ok(pose.target[0] < cometPos[0], 'chase target looks forward past nucleus toward Sun');
  const script = buildNarrationScript(getBodyById('saturn'));
  assert.ok(script.includes('Saturn') && script.includes('9.58 AU'));
});

test('living moon catalogs define Galilean moons and Saturn moons', () => {
  assert.deepEqual(JUPITER_MOONS.map((m) => m.id), ['io', 'europa', 'ganymede', 'callisto']);
  assert.deepEqual(SATURN_MOONS.map((m) => m.id), ['enceladus', 'rhea', 'titan']);
});

test('formatLightTime and computeLightTravelInfo produce realistic light-speed durations', () => {
  assert.equal(formatLightTime(42.34), '42.3s');
  assert.equal(formatLightTime(499), '8m 19s');
  assert.equal(formatLightTime(5400), '1h 30m');
  const sunEarth = computeLightTravelInfo('sun', 'earth');
  assert.ok(sunEarth.seconds > 490 && sunEarth.seconds < 510);
  assert.equal(sunEarth.formatted, '8m 19s');
  const voyagerEarth = computeLightTravelInfo('earth', 'voyager');
  assert.ok(voyagerEarth.au > 160 && voyagerEarth.formatted.includes('h'));
});

test('computeRadarPoint maps Sun to center and separates inner vs outer worlds inside bounds', () => {
  const c = computeRadarPoint([0, 0, 0], 43, 56, 48);
  assert.equal(c.x, 56);
  assert.equal(c.y, 56);
  const ear = computeRadarPoint([10.2, 0, 0], 43, 56, 48);
  const nep = computeRadarPoint([34.4, 0, 0], 43, 56, 48);
  assert.ok(ear.x > 66 && nep.x > ear.x && nep.x <= 104);
});

test('findAlignmentSimTime finds real eclipse, syzygy, and perihelion moments', () => {
  const tEclipse = findAlignmentSimTime('eclipse');
  const earth = getBodyById('earth');
  const [ex, , ez] = computeOrbitPosition(earth, tEclipse, 0);
  const el = Math.hypot(ex, ez);
  const ma = tEclipse * 2.3 + 0.4;
  const dot = Math.cos(ma) * (-ex / el) + Math.sin(ma) * (-ez / el);
  assert.ok(dot > 0.99, `expected Moon squarely between Earth and Sun, got dot=${dot}`);

  const tPeri = findAlignmentSimTime('perihelion');
  const comet = getBodyById('comet');
  const pPeri = computeCometPosition(comet, tPeri, 0);
  assert.ok(Math.hypot(...pPeri) < 12.5, 'comet should be near perihelion');

  const tSyzygy = findAlignmentSimTime('syzygy');
  assert.ok(Number.isFinite(tSyzygy));
});


