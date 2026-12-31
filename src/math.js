/**
 * Pure simulation math, Solar System catalog, tour helpers, and kinematics.
 * Decoupled from DOM and Three.js renderer so logic can be unit-tested cleanly.
 */

export const SUN_DATA = {
  id: 'sun',
  name: 'The Sun',
  classification: 'G-Type Main-Sequence Star',
  summary: 'Incandescent heart of our Solar System',
  size: 2.8,
  color: '#ffae42',
  accent: '#ffe38f',
  facts: {
    distance: '0 AU (Center)',
    diameter: '1,392,700 km',
    period: '230M yr (Galactic)',
    temperature: '5,500 °C surface',
    moons: '8 planets orbiting',
    note: 'Holds 99.86% of the Solar System mass and launches golden plasma flares across space.',
  },
};

export const TOUR_DWELL_SECONDS = 3.5;

export const VIEW_CARDS = {
  overview: {
    id: 'view-overview',
    name: 'Solar System',
    classification: '1 Star · 8 Planets · 1,100+ Rocks',
    summary: 'Our cosmic home inside the Milky Way',
    color: '#7a4ce0',
    accent: '#ffd984',
    facts: {
      distance: '30.1 AU span',
      diameter: '9 billion km wide',
      period: '4.6 billion yr old',
      temperature: '-200 to 5,500 °C',
      moons: '290+ known moons',
      note: 'Click Inner for rocky worlds, Outer for giant planets, or Tour for a 3.5s guided flyby.',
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
      note: 'Compact dense worlds warmed by the Sun with rocky crusts, iron cores, and bright skies.',
    },
  },
  outer: {
    id: 'view-outer',
    name: 'Outer System',
    classification: 'Asteroid Belt & 4 Giant Worlds',
    summary: 'Jupiter, Saturn, Uranus & Neptune',
    color: '#3474dc',
    accent: '#88e2ff',
    facts: {
      distance: '2.7 to 30.1 AU',
      diameter: '49,244–139,820 km',
      period: '12 to 165 years',
      temperature: '-200 to -110 °C',
      moons: '285+ known moons',
      note: 'Beyond the rocky Asteroid Belt lie vast gas and ice giants sculpted with rings and storms.',
    },
  },
};

export const CAMERA_PRESETS = {
  overview: {
    label: 'Overview',
    position: [26, 22, 54],
    target: [0, 0, 0],
    duration: 1.4,
    arcLift: 9.0,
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
    position: [-28, 16, 36],
    target: [8, 0, 0],
    duration: 1.5,
    arcLift: 8.5,
    fovBoost: 9.5,
  },
};

export const LIGHTING_MOODS = {
  twilight: {
    label: 'Nebula',
    skyTop: '#030512',
    skyMid: '#101438',
    skyHorizon: '#2a1654',
    nebulaA: '#7a4ce0',
    nebulaB: '#288ac4',
    dustTint: '#d8a6ff',
    starOpacity: 1.0,
  },
  dawn: {
    label: 'Rose',
    skyTop: '#060312',
    skyMid: '#1c1038',
    skyHorizon: '#461a48',
    nebulaA: '#dc629e',
    nebulaB: '#6a4cc8',
    dustTint: '#ffc2dc',
    starOpacity: 1.0,
  },
  golden: {
    label: 'Aurora',
    skyTop: '#020710',
    skyMid: '#0a2036',
    skyHorizon: '#123a48',
    nebulaA: '#2ac4ac',
    nebulaB: '#4e7ee6',
    dustTint: '#9efae8',
    starOpacity: 0.96,
  },
  midnight: {
    label: 'Deep',
    skyTop: '#010207',
    skyMid: '#050b1c',
    skyHorizon: '#0b1634',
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
    classification: 'Terrestrial Planet · 1st',
    summary: 'Swift cratered world hugging the Sun',
    radius: 5.5,
    size: 0.42,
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
      note: 'Its huge iron core spans nearly 85% of the planet width, leaving cliff ridges everywhere.',
    },
  },
  {
    id: 'venus',
    name: 'Venus',
    classification: 'Terrestrial Planet · 2nd',
    summary: 'Cloud-veiled amber furnace',
    radius: 7.7,
    size: 0.66,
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
      note: 'Spins backward under golden sulfuric clouds, making a single day longer than its year.',
    },
  },
  {
    id: 'earth',
    name: 'Earth',
    classification: 'Terrestrial Planet · 3rd',
    summary: 'Living ocean world & lunar companion',
    radius: 10.2,
    size: 0.74,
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
      note: 'Glowing golden cities trace its night hemisphere beneath swirling white cloud bands.',
    },
  },
  {
    id: 'mars',
    name: 'Mars',
    classification: 'Terrestrial Planet · 4th',
    summary: 'Rust-red canyon & polar cap world',
    radius: 12.8,
    size: 0.56,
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
      note: 'Home to Olympus Mons, a shield volcano nearly three times taller than Mount Everest.',
    },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    classification: 'Gas Giant · 5th',
    summary: 'Colossal banded storm world',
    radius: 19.6,
    size: 1.65,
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
      note: 'Its Great Red Spot is a raging cyclone wider than Earth, escorted by icy Europa and Io.',
    },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    classification: 'Gas Giant · 6th',
    summary: 'Jewel of the Solar System rings',
    radius: 25.0,
    size: 1.38,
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
      note: 'Sculpted rings of ice dust stretch over 280,000 km wide yet stand only meters thick.',
    },
  },
  {
    id: 'uranus',
    name: 'Uranus',
    classification: 'Ice Giant · 7th',
    summary: 'Sideways pale aquamarine world',
    radius: 29.8,
    size: 0.98,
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
      note: 'Rolls along its orbit tilted nearly 98 degrees, flanked by a crisp vertical ring.',
    },
  },
  {
    id: 'neptune',
    name: 'Neptune',
    classification: 'Ice Giant · 8th',
    summary: 'Deep cobalt windswept giant',
    radius: 34.4,
    size: 0.94,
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
      note: 'Supersonic methane winds whip across its indigo clouds at over 2,000 km per hour.',
    },
  },
];

export const ASTEROID_BELT = {
  innerRadius: 14.5,
  outerRadius: 17.1,
  count: 1100,
  verticalSpread: 1.4,
};

export const TOUR_ORDER = ['sun', ...PLANET_DEFS.map((p) => p.id)];

/**
 * Looks up metadata and facts for the Sun or any planet by id.
 * @param {string} id
 */
export function getBodyById(id) {
  if (id === 'sun') return SUN_DATA;
  return PLANET_DEFS.find((p) => p.id === id) || null;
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
 * Computes a flattering camera viewing offset for flying up to the Sun or a planet.
 * @param {number} bodySize radius of target sphere
 * @param {string} bodyId
 * @returns {[number, number, number]}
 */
export function computeFocusOffset(bodySize, bodyId) {
  const mult = bodyId === 'sun' ? 4.8 : bodyId === 'saturn' ? 5.2 : 4.2;
  const dist = Math.max(2.3, bodySize * mult);
  const yFactor = bodyId === 'saturn' ? 0.58 : 0.36;
  return [dist * 0.72, dist * yFactor, dist * 0.85];
}

/**
 * Exponential frame-rate independent damping.
 * @param {number} current
 * @param {number} target
 * @param {number} lambda
 * @param {number} dt
 * @returns {number}
 */
export function damp(current, target, lambda, dt) {
  const safeDt = Math.max(0, Math.min(dt, 0.2));
  return current + (target - current) * (1 - Math.exp(-lambda * safeDt));
}

/**
 * Computes a 3D orbital position with inclination, gentle vertical bob,
 * and optional expanded showcase separation.
 * @param {{ radius: number, speed: number, phase: number, inclination: number, bobAmp: number }} orbit
 * @param {number} time
 * @param {number} explodeFactor 0 = normal, 1 = expanded 3D showcase
 * @returns {[number, number, number]}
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
  const bob = Math.sin(time * (orbit.speed * 2.1) + orbit.phase) * orbit.bobAmp;
  const tierOffset = clamped * Math.sin(orbit.phase * 1.7) * 3.8;
  return [flatX, tiltedY + bob + tierOffset, tiltedZ];
}

/**
 * Clamps and snaps the animation speed multiplier from UI buttons.
 * @param {number} raw
 * @returns {number}
 */
export function clampSpeed(raw) {
  if (!Number.isFinite(raw)) return 1.0;
  return Math.round(Math.max(0, Math.min(3, raw)) * 10) / 10;
}

/**
 * Computes canvas pixel dimensions so header + optional side facts panel + footer fit cleanly.
 * @param {number} viewportWidth
 * @param {number} viewportHeight
 * @param {number} headerHeight
 * @param {number} footerHeight
 * @param {number} sidePanelWidth
 * @returns {{ width: number, height: number }}
 */
export function computeCanvasSize(viewportWidth, viewportHeight, headerHeight, footerHeight, sidePanelWidth = 0) {
  const width = Math.max(200, Math.floor(viewportWidth - Math.max(0, Math.ceil(sidePanelWidth))));
  const reserved = Math.max(0, Math.ceil(headerHeight)) + Math.max(0, Math.ceil(footerHeight)) + 6;
  const height = Math.max(200, Math.floor(viewportHeight - reserved));
  return { width, height };
}

/**
 * Deterministic PRNG (Mulberry32) so procedural layouts stay stable across reloads.
 * @param {number} seed
 * @returns {() => number}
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
 * @param {number} t normalized 0..1
 * @returns {number}
 */
export function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Evaluates a 3D quadratic Bezier curve for swooping camera paths.
 * @param {[number, number, number]} p0
 * @param {[number, number, number]} p1
 * @param {[number, number, number]} p2
 * @param {number} t normalized 0..1
 * @returns {[number, number, number]}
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
 * @param {number} baseFov
 * @param {number} boost
 * @param {number} t normalized 0..1
 * @returns {number}
 */
export function computeTransitionFov(baseFov, boost, t) {
  const x = Math.max(0, Math.min(1, t));
  return baseFov + boost * Math.sin(x * Math.PI);
}

/**
 * Computes expanding pulse wave scale & opacity from elapsed time since trigger.
 * @param {number} age seconds since trigger
 * @param {number} duration seconds total
 * @returns {{ active: boolean, progress: number, scale: number, opacity: number }}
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
 * @param {number} orbitIndex 0..7 (Mercury..Neptune)
 * @param {number} waveAge seconds since wave started
 * @param {'all' | 'inner' | 'outer'} mode
 * @returns {number} glow intensity 0..1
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

