/**
 * Pure simulation math, Solar System catalog, dwarf planets, comet, probe,
 * Kuiper Belt config, comparison math, sound profiles, and tour kinematics.
 * Decoupled from DOM and Three.js renderer so logic can be unit-tested cleanly.
 */

export const SUN_DATA = {
  id: 'sun',
  name: 'The Sun',
  short: 'Sun',
  classification: 'G-Type Main-Sequence Star',
  summary: 'Incandescent heart of our Solar System',
  size: 2.8,
  diameterKm: 1392700,
  color: '#ffae42',
  accent: '#ffe38f',
  facts: {
    distance: '0 AU (Center)',
    diameter: '1,392,700 km',
    period: '230M yr (Galactic)',
    temperature: '5,500 °C surface',
    moons: '8 planets orbiting',
    note: 'Holds 99.86% of system mass and launches golden plasma flares.',
  },
};

export const TOUR_DWELL_SECONDS = 3.5;

export const VIEW_CARDS = {
  overview: {
    id: 'view-overview',
    name: 'Solar System',
    classification: '1 Star · 8 Planets · Dwarf Worlds',
    summary: 'Our cosmic home inside the Milky Way',
    color: '#7a4ce0',
    accent: '#ffd984',
    facts: {
      distance: '46+ AU span',
      diameter: '13+ billion km wide',
      period: '4.6 billion yr old',
      temperature: '-230 to 5,500 °C',
      moons: '290+ known moons',
      note: 'Explore planets, Ceres, Pluto, Comet Halley, and Voyager 1.',
    },
  },
  inner: {
    id: 'view-inner',
    name: 'Inner System',
    classification: '4 Rocky Terrestrial Worlds',
    summary: 'Mercury, Venus, Earth & Mars',
    color: '#d97638',
    accent: '#ffe0a0',
    facts: {
      distance: '0.39 to 1.52 AU',
      diameter: '4,879–12,742 km',
      period: '88 to 687 days',
      temperature: '-180 to 465 °C',
      moons: '3 total moons',
      note: 'Compact rocky worlds warmed close to the glowing Sun.',
    },
  },
  outer: {
    id: 'view-outer',
    name: 'Outer System',
    classification: 'Belts, Giants, Pluto & Voyager',
    summary: 'Asteroid Belt to icy Kuiper Belt',
    color: '#3474dc',
    accent: '#88e2ff',
    facts: {
      distance: '2.7 to 46+ AU',
      diameter: '2,377–139,820 km',
      period: '12 to 248 years',
      temperature: '-230 to -110 °C',
      moons: '290+ known moons',
      note: 'Giant storms, shadowed rings, Pluto, and the icy Kuiper Belt.',
    },
  },
};

export const CAMERA_PRESETS = {
  overview: {
    label: 'Overview',
    position: [32, 26, 66],
    target: [0, 0, 0],
    duration: 1.4,
    arcLift: 10.0,
    fovBoost: 7.5,
  },
  inner: {
    label: 'Inner',
    position: [13.5, 8.2, 16.5],
    target: [0.5, 0, 0],
    duration: 1.35,
    arcLift: 5.5,
    fovBoost: 8.5,
  },
  outer: {
    label: 'Outer',
    position: [-34, 18, 44],
    target: [8, 0, 0],
    duration: 1.5,
    arcLift: 9.5,
    fovBoost: 9.5,
  },
};

export const LIGHTING_MOODS = {
  twilight: {
    label: 'Nebula',
    skyTop: '#01020a',
    skyMid: '#090d28',
    skyHorizon: '#211046',
    nebulaA: '#7a4ce0',
    nebulaB: '#288ac4',
    dustTint: '#d8a6ff',
    starOpacity: 1.0,
  },
  dawn: {
    label: 'Rose',
    skyTop: '#030109',
    skyMid: '#140a2a',
    skyHorizon: '#38123b',
    nebulaA: '#dc629e',
    nebulaB: '#6a4cc8',
    dustTint: '#ffc2dc',
    starOpacity: 1.0,
  },
  golden: {
    label: 'Aurora',
    skyTop: '#01040a',
    skyMid: '#061528',
    skyHorizon: '#0e2d3b',
    nebulaA: '#2ac4ac',
    nebulaB: '#4e7ee6',
    dustTint: '#9efae8',
    starOpacity: 0.98,
  },
  midnight: {
    label: 'Deep',
    skyTop: '#000105',
    skyMid: '#030714',
    skyHorizon: '#081028',
    nebulaA: '#2d52a8',
    nebulaB: '#182452',
    dustTint: '#a6c6ff',
    starOpacity: 1.0,
  },
};

export const PLANET_DEFS = [
  {
    id: 'mercury',
    name: 'Mercury',
    short: 'Mer',
    classification: 'Terrestrial Planet · 1st',
    summary: 'Swift cratered world hugging the Sun',
    radius: 5.5,
    size: 0.42,
    diameterKm: 4879,
    speed: 0.86,
    phase: 0.35,
    inclination: 0.08,
    bobAmp: 0.08,
    tilt: 0.03,
    spinSpeed: 0.35,
    color: '#a89f96',
    accent: '#dcd3c7',
    facts: {
      distance: '0.39 AU (58M km)',
      diameter: '4,879 km',
      period: '88 Earth days',
      temperature: '-180 to 430 °C',
      moons: '0',
      note: 'Its iron core spans 85% of the planet, leaving tall cliff ridges.',
    },
  },
  {
    id: 'venus',
    name: 'Venus',
    short: 'Ven',
    classification: 'Terrestrial Planet · 2nd',
    summary: 'Cloud-veiled amber furnace',
    radius: 7.7,
    size: 0.66,
    diameterKm: 12104,
    speed: 0.66,
    phase: 1.65,
    inclination: -0.05,
    bobAmp: 0.1,
    tilt: 3.09,
    spinSpeed: -0.18,
    color: '#ddb478',
    accent: '#fae2b8',
    facts: {
      distance: '0.72 AU (108M km)',
      diameter: '12,104 km',
      period: '225 Earth days',
      temperature: '465 °C avg',
      moons: '0',
      note: 'Spins backward; one Venusian day is longer than its year.',
    },
  },
  {
    id: 'earth',
    name: 'Earth',
    short: 'Ear',
    classification: 'Terrestrial Planet · 3rd',
    summary: 'Living ocean world & lunar companion',
    radius: 10.2,
    size: 0.74,
    diameterKm: 12742,
    speed: 0.52,
    phase: 2.85,
    inclination: 0.03,
    bobAmp: 0.12,
    tilt: 0.41,
    spinSpeed: 0.95,
    color: '#2e78cc',
    accent: '#7cd8ff',
    facts: {
      distance: '1.00 AU (150M km)',
      diameter: '12,742 km',
      period: '365.25 days',
      temperature: '15 °C avg',
      moons: '1 (Moon)',
      note: 'Golden city lights glow on its night side beneath swirling clouds.',
    },
  },
  {
    id: 'mars',
    name: 'Mars',
    short: 'Mar',
    classification: 'Terrestrial Planet · 4th',
    summary: 'Rust-red canyon & polar cap world',
    radius: 12.8,
    size: 0.56,
    diameterKm: 6779,
    speed: 0.41,
    phase: 4.15,
    inclination: -0.07,
    bobAmp: 0.14,
    tilt: 0.44,
    spinSpeed: 0.88,
    color: '#cf5d3b',
    accent: '#f59876',
    facts: {
      distance: '1.52 AU (228M km)',
      diameter: '6,779 km',
      period: '687 Earth days',
      temperature: '-65 °C avg',
      moons: '2 (Phobos, Deimos)',
      note: 'Olympus Mons rises nearly three times taller than Everest.',
    },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    short: 'Jup',
    classification: 'Gas Giant · 5th',
    summary: 'Colossal banded storm world',
    radius: 19.6,
    size: 1.65,
    diameterKm: 139820,
    speed: 0.25,
    phase: 0.78,
    inclination: 0.04,
    bobAmp: 0.2,
    tilt: 0.05,
    spinSpeed: 1.45,
    color: '#cfa074',
    accent: '#f2d8b6',
    facts: {
      distance: '5.20 AU (778M km)',
      diameter: '139,820 km',
      period: '11.9 Earth years',
      temperature: '-110 °C clouds',
      moons: '95 known',
      note: 'Its Great Red Spot is a raging storm wider than planet Earth.',
    },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    short: 'Sat',
    classification: 'Gas Giant · 6th',
    summary: 'Jewel of the Solar System rings',
    radius: 25.0,
    size: 1.38,
    diameterKm: 116460,
    speed: 0.18,
    phase: 3.55,
    inclination: -0.08,
    bobAmp: 0.24,
    tilt: 0.46,
    spinSpeed: 1.32,
    color: '#dfc48e',
    accent: '#faecc8',
    facts: {
      distance: '9.58 AU (1.43B km)',
      diameter: '116,460 km',
      period: '29.5 Earth years',
      temperature: '-140 °C clouds',
      moons: '146 known',
      note: 'Its rings cast a sharp planet shadow across 280,000 km of ice.',
    },
  },
  {
    id: 'uranus',
    name: 'Uranus',
    short: 'Ura',
    classification: 'Ice Giant · 7th',
    summary: 'Sideways pale aquamarine world',
    radius: 29.8,
    size: 0.98,
    diameterKm: 50724,
    speed: 0.13,
    phase: 5.05,
    inclination: 0.11,
    bobAmp: 0.26,
    tilt: 1.71,
    spinSpeed: -1.05,
    color: '#7cd8e2',
    accent: '#c8f8fc',
    facts: {
      distance: '19.2 AU (2.87B km)',
      diameter: '50,724 km',
      period: '84 Earth years',
      temperature: '-195 °C clouds',
      moons: '28 known',
      note: 'Rolls sideways at a 98° tilt beneath a delicate vertical ring.',
    },
  },
  {
    id: 'neptune',
    name: 'Neptune',
    short: 'Nep',
    classification: 'Ice Giant · 8th',
    summary: 'Deep cobalt windswept giant',
    radius: 34.4,
    size: 0.94,
    diameterKm: 49244,
    speed: 0.1,
    phase: 1.95,
    inclination: -0.1,
    bobAmp: 0.28,
    tilt: 0.49,
    spinSpeed: 1.12,
    color: '#3464dc',
    accent: '#88b4ff',
    facts: {
      distance: '30.1 AU (4.50B km)',
      diameter: '49,244 km',
      period: '165 Earth years',
      temperature: '-200 °C clouds',
      moons: '16 known',
      note: 'Supersonic winds whip its indigo clouds past 2,000 km/h.',
    },
  },
];

export const EXTRA_BODIES = [
  {
    id: 'ceres',
    name: 'Ceres',
    short: 'Cer',
    classification: 'Dwarf Planet · Asteroid Belt',
    summary: 'Largest world inside the rocky belt',
    radius: 15.8,
    size: 0.26,
    diameterKm: 939,
    speed: 0.31,
    phase: 2.35,
    inclination: 0.18,
    bobAmp: 0.14,
    tilt: 0.07,
    spinSpeed: 1.0,
    color: '#8e8a84',
    accent: '#d6d2cc',
    facts: {
      distance: '2.77 AU (414M km)',
      diameter: '939 km',
      period: '4.6 Earth years',
      temperature: '-105 °C avg',
      moons: '0',
      note: 'Bright salt spots shine in Occator Crater above icy rock.',
    },
  },
  {
    id: 'pluto',
    name: 'Pluto',
    short: 'Plu',
    classification: 'Dwarf Planet · Kuiper Belt',
    summary: 'Heart-marked icy outer world & Charon',
    radius: 40.6,
    size: 0.36,
    diameterKm: 2377,
    speed: 0.07,
    phase: 4.35,
    inclination: 0.29,
    bobAmp: 0.32,
    tilt: 2.13,
    spinSpeed: -0.45,
    color: '#d4b292',
    accent: '#f2e4d6',
    facts: {
      distance: '39.5 AU (5.9B km)',
      diameter: '2,377 km',
      period: '248 Earth years',
      temperature: '-229 °C avg',
      moons: '5 (incl. Charon)',
      note: 'A pale nitrogen-ice heart sweeps across its frozen plains.',
    },
  },
  {
    id: 'comet',
    name: 'Comet Halley',
    short: 'Com',
    classification: 'Periodic Comet · Dual Tail',
    summary: 'Icy wanderer trailing cyan & gold',
    semiMajor: 30.5,
    eccentricity: 0.62,
    size: 0.34,
    diameterKm: 11,
    speed: 0.24,
    phase: 1.15,
    inclination: 0.26,
    color: '#6ce8ff',
    accent: '#d8fbff',
    facts: {
      distance: '0.6 to 35 AU',
      diameter: '11 km nucleus',
      period: '75–76 Earth years',
      temperature: '-200 to 90 °C',
      moons: 'Ion & dust tails',
      note: 'Solar winds push its blue ion tail straight away from the Sun.',
    },
  },
  {
    id: 'voyager',
    name: 'Voyager 1',
    short: 'Vgr',
    classification: 'Deep Space Probe · 1977',
    summary: 'Humanity’s farthest cosmic envoy',
    radius: 31.8,
    size: 0.48,
    diameterKm: 0.004,
    speed: 0.14,
    phase: 0.15,
    inclination: -0.22,
    bobAmp: 0.38,
    color: '#d9d4c4',
    accent: '#ffd880',
    facts: {
      distance: '165+ AU (Real space)',
      diameter: '3.7 m dish',
      period: 'Interstellar path',
      temperature: '-200 °C ambient',
      moons: 'Golden Record',
      note: 'Carries Earth’s music and star map past the outer giants.',
    },
  },
];

export const ASTEROID_BELT = {
  innerRadius: 14.5,
  outerRadius: 17.1,
  count: 1100,
  verticalSpread: 1.4,
};

export const KUIPER_BELT = {
  innerRadius: 38.4,
  outerRadius: 46.2,
  count: 900,
  verticalSpread: 2.8,
};

export const TOUR_ORDER = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'mars',
  'ceres',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
  'comet',
  'voyager',
];

/**
 * Distinct Web Audio ambient sound signatures per celestial body.
 */
export const BODY_SOUND_PROFILES = {
  sun: { base: 65.41, wave: 'sawtooth', cutoff: 190, shimmer: 130.81, chime: 392.0 },
  mercury: { base: 146.83, wave: 'triangle', cutoff: 620, shimmer: 220.0, chime: 587.33 },
  venus: { base: 123.47, wave: 'sine', cutoff: 340, shimmer: 185.0, chime: 493.88 },
  earth: { base: 110.0, wave: 'sine', cutoff: 520, shimmer: 164.81, chime: 523.25 },
  mars: { base: 98.0, wave: 'triangle', cutoff: 310, shimmer: 146.83, chime: 440.0 },
  ceres: { base: 130.81, wave: 'triangle', cutoff: 420, shimmer: 196.0, chime: 523.25 },
  jupiter: { base: 55.0, wave: 'sawtooth', cutoff: 160, shimmer: 110.0, chime: 329.63 },
  saturn: { base: 82.41, wave: 'sine', cutoff: 460, shimmer: 246.94, chime: 659.25 },
  uranus: { base: 164.81, wave: 'sine', cutoff: 760, shimmer: 329.63, chime: 739.99 },
  neptune: { base: 155.56, wave: 'sine', cutoff: 820, shimmer: 311.13, chime: 783.99 },
  pluto: { base: 92.5, wave: 'triangle', cutoff: 260, shimmer: 185.0, chime: 466.16 },
  comet: { base: 196.0, wave: 'sine', cutoff: 1050, shimmer: 392.0, chime: 880.0 },
  voyager: { base: 174.61, wave: 'square', cutoff: 540, shimmer: 349.23, chime: 698.46 },
};

/**
 * Looks up metadata and facts for the Sun, any planet, dwarf planet, comet, or probe.
 * @param {string} id
 */
export function getBodyById(id) {
  if (id === 'sun') return SUN_DATA;
  return PLANET_DEFS.find((p) => p.id === id) || EXTRA_BODIES.find((b) => b.id === id) || null;
}

/**
 * Returns the next or previous body id along the guided tour sequence.
 * @param {string | null} currentId
 * @param {number} step +1 or -1
 * @returns {string}
 */
export function getAdjacentBodyId(currentId, step = 1) {
  const idx = TOUR_ORDER.indexOf(currentId || 'sun');
  const safeIdx = idx < 0 ? 0 : idx;
  const n = TOUR_ORDER.length;
  return TOUR_ORDER[((safeIdx + step) % n + n) % n];
}

/**
 * Computes comparison metrics & proportional SVG circle radii for Planet Comparison Mode.
 * @param {{ name: string, diameterKm: number }} bodyA
 * @param {{ name: string, diameterKm: number }} bodyB
 */
export function computeCompareMetrics(bodyA, bodyB) {
  const dA = Math.max(0.001, bodyA?.diameterKm || 1);
  const dB = Math.max(0.001, bodyB?.diameterKm || 1);
  const maxD = Math.max(dA, dB);
  const rawRatio = maxD / Math.min(dA, dB);
  const ratioText =
    rawRatio >= 1000
      ? `${Math.round(rawRatio).toLocaleString()}× wider`
      : rawRatio >= 10
        ? `${rawRatio.toFixed(1)}× wider`
        : `${rawRatio.toFixed(2)}× wider`;
  const largerName = dA >= dB ? bodyA.name : bodyB.name;
  const radA = Math.max(5, Math.min(30, 30 * Math.pow(dA / maxD, 0.36)));
  const radB = Math.max(5, Math.min(30, 30 * Math.pow(dB / maxD, 0.36)));
  return { ratioText, largerName, radA, radB };
}

/**
 * Computes a flattering camera viewing offset for flying up to the Sun, planets, comet, or Voyager.
 * @param {number} bodySize
 * @param {string} bodyId
 * @returns {[number, number, number]}
 */
export function computeFocusOffset(bodySize, bodyId) {
  if (bodyId === 'comet') return [3.8, 1.8, 4.6];
  if (bodyId === 'voyager') return [2.1, 1.0, 2.6];
  if (bodyId === 'ceres') return [1.5, 0.7, 1.8];
  if (bodyId === 'pluto') return [2.1, 0.9, 2.4];
  const mult = bodyId === 'sun' ? 4.8 : bodyId === 'saturn' ? 5.2 : 4.2;
  const dist = Math.max(2.2, bodySize * mult);
  const yFactor = bodyId === 'saturn' ? 0.58 : 0.36;
  return [dist * 0.72, dist * yFactor, dist * 0.85];
}

/**
 * Exponential frame-rate independent damping.
 */
export function damp(current, target, lambda, dt) {
  const safeDt = Math.max(0, Math.min(dt, 0.2));
  return current + (target - current) * (1 - Math.exp(-lambda * safeDt));
}

/**
 * Computes a 3D orbital position with inclination, gentle vertical bob,
 * and optional expanded showcase separation.
 */
export function computeOrbitPosition(orbit, time, explodeFactor = 0) {
  const clamped = Math.max(0, Math.min(1, explodeFactor));
  const expand = 1 + clamped * 0.34;
  const r = orbit.radius * expand;
  const angle = time * orbit.speed + orbit.phase;
  const flatX = Math.cos(angle) * r;
  const flatZ = Math.sin(angle) * r;
  const incl = orbit.inclination + clamped * 0.14 * (orbit.inclination >= 0 ? 1 : -1);
  const tiltedY = flatZ * Math.sin(incl);
  const tiltedZ = flatZ * Math.cos(incl);
  const bob = Math.sin(time * (orbit.speed * 2.1) + orbit.phase) * (orbit.bobAmp || 0);
  const tierOffset = clamped * Math.sin(orbit.phase * 1.7) * 3.8;
  return [flatX, tiltedY + bob + tierOffset, tiltedZ];
}

/**
 * Computes Halley-style comet position along an eccentric elliptical orbit.
 */
export function computeCometPosition(cometDef, time, explodeFactor = 0) {
  const expand = 1 + Math.max(0, Math.min(1, explodeFactor)) * 0.2;
  const a = cometDef.semiMajor * expand;
  const e = cometDef.eccentricity;
  const b = a * Math.sqrt(1 - e * e);
  const c = a * e; // focus offset so Sun sits at origin!
  const angle = time * cometDef.speed + cometDef.phase;
  const x = Math.cos(angle) * a - c;
  const zRaw = Math.sin(angle) * b;
  const y = zRaw * Math.sin(cometDef.inclination);
  const z = zRaw * Math.cos(cometDef.inclination);
  return [x, y, z];
}

/**
 * Clamps and snaps the animation speed multiplier from UI buttons.
 */
export function clampSpeed(raw) {
  if (!Number.isFinite(raw)) return 1.0;
  return Math.round(Math.max(0, Math.min(3, raw)) * 10) / 10;
}

/**
 * Computes canvas pixel dimensions so header + optional side panel + footer fit cleanly.
 */
export function computeCanvasSize(viewportWidth, viewportHeight, headerHeight, footerHeight, sidePanelWidth = 0) {
  const width = Math.max(200, Math.floor(viewportWidth - Math.max(0, Math.ceil(sidePanelWidth))));
  const reserved = Math.max(0, Math.ceil(headerHeight)) + Math.max(0, Math.ceil(footerHeight)) + 6;
  const height = Math.max(200, Math.floor(viewportHeight - reserved));
  return { width, height };
}

/**
 * Deterministic PRNG (Mulberry32) so procedural layouts stay stable across reloads.
 */
export function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smooth cubic ease-in-out curve for cinematic camera glides.
 */
export function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Evaluates a 3D quadratic Bezier curve for swooping camera paths.
 */
export function evaluateBezierArc(p0, p1, p2, t) {
  const u = Math.max(0, Math.min(1, t));
  const inv = 1 - u;
  return [
    inv * inv * p0[0] + 2 * inv * u * p1[0] + u * u * p2[0],
    inv * inv * p0[1] + 2 * inv * u * p1[1] + u * u * p2[1],
    inv * inv * p0[2] + 2 * inv * u * p1[2] + u * u * p2[2],
  ];
}

/**
 * Computes a gentle FOV swoop peaking mid-flight during camera transitions.
 */
export function computeTransitionFov(baseFov, boost, t) {
  const x = Math.max(0, Math.min(1, t));
  return baseFov + boost * Math.sin(x * Math.PI);
}

/**
 * Computes expanding pulse wave scale & opacity from elapsed time since trigger.
 */
export function computePulseState(age, duration = 1.55) {
  if (age < 0 || age >= duration) {
    return { active: false, progress: 1, scale: 1, opacity: 0 };
  }
  const p = age / duration;
  const eased = 1 - Math.pow(1 - p, 3);
  return {
    active: true,
    progress: p,
    scale: 1 + eased * 18.0,
    opacity: (1 - p) * (1 - p) * 0.85,
  };
}

/**
 * Computes a sequential illumination ripple across planet orbit rings when clicking
 * Overview ('all'), Inner ('inner'), or Outer ('outer').
 */
export function computeOrbitWaveGlow(orbitIndex, waveAge, mode = 'all') {
  if (waveAge < 0 || orbitIndex < 0 || orbitIndex > 7) return 0;
  if (mode === 'inner' && orbitIndex > 3) return 0;
  if (mode === 'outer' && orbitIndex < 4) return 0;
  const localIdx = mode === 'outer' ? orbitIndex - 4 : orbitIndex;
  const delay = localIdx * 0.14;
  const localAge = waveAge - delay;
  const span = 0.95;
  if (localAge <= 0 || localAge >= span) return 0;
  return Math.sin((localAge / span) * Math.PI);
}

export const TIME_TRAVEL = {
  baseYear: 2027,
  minOffsetYears: -20,
  maxOffsetYears: 20,
  simSecondsPerYear: 4.5,
};

/**
 * Converts simulation time in seconds into an integer epoch calendar year label.
 * @param {number} simTime
 */
export function computeEpochYear(simTime) {
  const safe = Number.isFinite(simTime) ? simTime : 0;
  return Math.round(TIME_TRAVEL.baseYear + safe / TIME_TRAVEL.simSecondsPerYear);
}

/**
 * Converts a clamped year offset (-20..+20) into simulation time in seconds.
 * @param {number} offsetYears
 */
export function yearOffsetToSimTime(offsetYears) {
  const safe = Number.isFinite(offsetYears) ? offsetYears : 0;
  const clamped = Math.max(TIME_TRAVEL.minOffsetYears, Math.min(TIME_TRAVEL.maxOffsetYears, safe));
  return clamped * TIME_TRAVEL.simSecondsPerYear;
}

/**
 * Computes a trailing cinematic free-fly chase camera pose riding behind Comet Halley's
 * glowing coma looking forward along its dual tails or back toward the Sun.
 * @param {[number, number, number]} cometPos
 * @param {number} time
 */
export function computeCometChasePose(cometPos, time = 0) {
  const [cx, cy, cz] = cometPos;
  const dist = Math.max(0.001, Math.hypot(cx, cy, cz));
  // Unit vector pointing away from the Sun (the tail streaming direction)
  const ax = cx / dist;
  const ay = cy / dist;
  const az = cz / dist;
  // Sideways vector perpendicular in XZ so we see both ion and dust tails fanning out
  const sx = -az;
  const sz = ax;
  const sway = Math.sin(time * 0.65) * 0.65;
  const pos = [
    cx + ax * 4.4 + sx * (2.6 + sway),
    cy + ay * 4.4 + 1.35 + Math.cos(time * 0.45) * 0.25,
    cz + az * 4.4 + sz * (2.6 + sway),
  ];
  const target = [
    cx - ax * 1.4,
    cy - ay * 1.4,
    cz - az * 1.4,
  ];
  return { position: pos, target };
}

/**
 * Builds a concise spoken narration script for Web Speech API Tour readout.
 * @param {{ name: string, classification: string, summary: string, facts?: { note?: string, distance?: string } }} body
 */
export function buildNarrationScript(body) {
  if (!body) return '';
  const dist = body.facts?.distance ? ` Located at ${body.facts.distance}.` : '';
  const note = body.facts?.note ? ` ${body.facts.note}` : '';
  return `${body.name}. ${body.summary}.${dist}${note}`;
}

/**
 * Canonical mean orbital distances in Astronomical Units (AU) for light-speed calculations.
 */
export const BODY_DISTANCE_AU = {
  sun: 0,
  mercury: 0.39,
  venus: 0.72,
  earth: 1.0,
  mars: 1.52,
  ceres: 2.77,
  jupiter: 5.2,
  saturn: 9.58,
  uranus: 19.2,
  neptune: 30.1,
  pluto: 39.5,
  comet: 18.0,
  voyager: 165.0,
};

/** 1 AU divided by speed of light (~499.005 seconds). */
export const LIGHT_SECONDS_PER_AU = 499.005;

/**
 * Detailed moon definitions for living Jupiter and Saturn satellite systems.
 */
export const JUPITER_MOONS = [
  { id: 'io', name: 'Io', size: 0.145, dist: 2.28, speed: 2.15, phase: 0.4, tilt: 0.04 },
  { id: 'europa', name: 'Europa', size: 0.125, dist: 2.76, speed: 1.55, phase: 2.1, tilt: -0.05 },
  { id: 'ganymede', name: 'Ganymede', size: 0.195, dist: 3.32, speed: 1.08, phase: 4.0, tilt: 0.06 },
  { id: 'callisto', name: 'Callisto', size: 0.17, dist: 3.92, speed: 0.72, phase: 5.3, tilt: -0.03 },
];

export const SATURN_MOONS = [
  { id: 'enceladus', name: 'Enceladus', size: 0.095, dist: 2.86, speed: 2.0, phase: 1.1, tilt: 0.03 },
  { id: 'rhea', name: 'Rhea', size: 0.13, dist: 3.22, speed: 1.42, phase: 4.5, tilt: -0.04 },
  { id: 'titan', name: 'Titan', size: 0.255, dist: 3.84, speed: 0.96, phase: 2.2, tilt: 0.05 },
];

/**
 * Formats a light-speed duration in seconds into crisp human-readable units.
 * @param {number} seconds
 */
export function formatLightTime(seconds) {
  const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  if (s < 60) return `${s.toFixed(1)}s`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rem = Math.round(s % 60);
    return `${m}m ${String(rem).padStart(2, '0')}s`;
  }
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

/**
 * Computes light-speed travel time between two bodies from their live 3D scene positions.
 * Falls back to canonical orbital AU difference if positions are missing.
 * @param {string} idA
 * @param {string} idB
 * @param {[number, number, number] | null} posA
 * @param {[number, number, number] | null} posB
 */
export function computeLightTravelInfo(idA, idB, posA = null, posB = null) {
  let au = 0;
  if (idA === 'voyager' || idB === 'voyager') {
    const other = idA === 'voyager' ? idB : idA;
    au = Math.abs(BODY_DISTANCE_AU.voyager - (BODY_DISTANCE_AU[other] ?? 0));
  } else if (posA && posB) {
    // Scene radii map roughly non-linearly; scale each body's unit vector by its AU radius
    const auA = BODY_DISTANCE_AU[idA] ?? 1;
    const auB = BODY_DISTANCE_AU[idB] ?? 1;
    const lenA = Math.hypot(posA[0], posA[1], posA[2]);
    const lenB = Math.hypot(posB[0], posB[1], posB[2]);
    const ax = lenA > 0.001 ? (posA[0] / lenA) * auA : 0;
    const ay = lenA > 0.001 ? (posA[1] / lenA) * auA : 0;
    const az = lenA > 0.001 ? (posA[2] / lenA) * auA : 0;
    const bx = lenB > 0.001 ? (posB[0] / lenB) * auB : 0;
    const by = lenB > 0.001 ? (posB[1] / lenB) * auB : 0;
    const bz = lenB > 0.001 ? (posB[2] / lenB) * auB : 0;
    au = Math.hypot(ax - bx, ay - by, az - bz);
  } else {
    au = Math.abs((BODY_DISTANCE_AU[idA] ?? 0) - (BODY_DISTANCE_AU[idB] ?? 0));
  }
  const seconds = au * LIGHT_SECONDS_PER_AU;
  return {
    au,
    seconds,
    formatted: formatLightTime(seconds),
    auLabel: `${au.toFixed(au >= 10 ? 1 : 2)} AU`,
  };
}

/**
 * Projects a 3D world (x, z) position onto the inline SVG radar minimap using
 * a gentle radial power curve so inner rocky worlds remain distinct from outer giants.
 * @param {[number, number, number]} worldPos
 * @param {number} maxWorldRadius
 * @param {number} center
 * @param {number} maxRadarR
 */
export function computeRadarPoint(worldPos, maxWorldRadius = 43, center = 56, maxRadarR = 48) {
  const x = worldPos[0] || 0;
  const z = worldPos[2] || 0;
  const dist = Math.hypot(x, z);
  if (dist < 0.001) return { x: center, y: center };
  const clamped = Math.min(1, dist / Math.max(0.001, maxWorldRadius));
  const scaledR = Math.pow(clamped, 0.58) * maxRadarR;
  return {
    x: center + (x / dist) * scaledR,
    y: center + (z / dist) * scaledR,
  };
}

/**
 * Deterministic event solver returning a simulation timestamp inside [-90s..+90s]
 * (years 2007..2047) for dramatic cosmic alignments:
 *  - 'syzygy': tightest planetary alignment across Mercury, Venus, Earth, Mars & Jupiter
 *  - 'eclipse': Earth's Moon passing squarely between Earth and the Sun
 *  - 'perihelion': Comet Halley swooping closest to the Sun with blazing dual tails
 * @param {'syzygy' | 'eclipse' | 'perihelion'} eventId
 */
export function findAlignmentSimTime(eventId) {
  const minT = yearOffsetToSimTime(TIME_TRAVEL.minOffsetYears);
  const maxT = yearOffsetToSimTime(TIME_TRAVEL.maxOffsetYears);

  if (eventId === 'perihelion') {
    const comet = EXTRA_BODIES.find((b) => b.id === 'comet');
    if (!comet) return 0;
    // Perihelion occurs when cos(t * speed + phase) = +1 -> t = (2*pi*k - phase) / speed
    let bestT = 0;
    let bestDist = Infinity;
    for (let t = minT; t <= maxT; t += 0.25) {
      const p = computeCometPosition(comet, t, 0);
      const d = Math.hypot(p[0], p[1], p[2]);
      if (d < bestDist) {
        bestDist = d;
        bestT = t;
      }
    }
    return bestT;
  }

  if (eventId === 'eclipse') {
    const earth = PLANET_DEFS.find((p) => p.id === 'earth');
    if (!earth) return 0;
    let bestT = 0;
    let bestAlign = -Infinity;
    // Moon uses speed=2.3, phase=0.4 around Earth; align moon direction with (-earthPos) toward Sun
    for (let t = -30; t <= 30; t += 0.05) {
      const [ex, , ez] = computeOrbitPosition(earth, t, 0);
      const el = Math.max(0.001, Math.hypot(ex, ez));
      const toSunX = -ex / el;
      const toSunZ = -ez / el;
      const ma = t * 2.3 + 0.4;
      const align = Math.cos(ma) * toSunX + Math.sin(ma) * toSunZ;
      if (align > bestAlign) {
        bestAlign = align;
        bestT = t;
      }
    }
    return bestT;
  }

  // 'syzygy': minimize angular spread across Venus, Earth, Mars, Jupiter, Saturn
  const targets = PLANET_DEFS.slice(1, 6);
  let bestT = 0;
  let bestCoherence = -Infinity;
  for (let t = minT; t <= maxT; t += 0.18) {
    let sumX = 0;
    let sumZ = 0;
    for (let i = 0; i < targets.length; i += 1) {
      const ang = t * targets[i].speed + targets[i].phase;
      sumX += Math.cos(ang);
      sumZ += Math.sin(ang);
    }
    const coherence = Math.hypot(sumX, sumZ);
    if (coherence > bestCoherence) {
      bestCoherence = coherence;
      bestT = t;
    }
  }
  return bestT;
}


