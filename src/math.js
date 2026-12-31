/**
 * Pure simulation math, presets, and kinematics for Solstice Observatory.
 * Decoupled from DOM and Three.js renderer so logic can be unit-tested cleanly.
 */

export const CAMERA_PRESETS = {
  overview: {
    label: 'Overview',
    position: [17.8, 10.6, 24.5],
    target: [0, 3.9, 0],
    duration: 1.35,
    arcLift: 6.2,
    fovBoost: 7.5,
  },
  core: {
    label: 'Core',
    position: [5.4, 5.5, 7.6],
    target: [0, 4.95, 0],
    duration: 1.25,
    arcLift: 3.4,
    fovBoost: 8.5,
  },
  islets: {
    label: 'Islets',
    position: [-26.5, 11.2, 22.0],
    target: [0.0, 3.6, -2.5],
    duration: 1.55,
    arcLift: 8.0,
    fovBoost: 10.0,
  },
  skyward: {
    label: 'Skyward',
    position: [9.2, 1.35, 12.2],
    target: [0, 8.8, -1.5],
    duration: 1.45,
    arcLift: -1.8,
    fovBoost: 12.0,
  },
};

export const LIGHTING_MOODS = {
  twilight: {
    label: 'Twilight',
    skyTop: '#0b1836',
    skyMid: '#2a4576',
    skyHorizon: '#e59d6c',
    fogColor: '#48557c',
    fogDensity: 0.0105,
    keyColor: '#ffd09c',
    keyIntensity: 3.1,
    keyPosition: [18, 14, 15],
    hemiSky: '#82ace8',
    hemiGround: '#3e3854',
    hemiIntensity: 1.25,
    rimColor: '#98cbff',
    rimIntensity: 1.45,
    starOpacity: 0.8,
    cloudColor: '#d49a89',
    cloudShadow: '#2b3b64',
    sunColor: '#ffe7ba',
    sunDir: [0.68, 0.24, -0.69],
  },
  dawn: {
    label: 'Dawn',
    skyTop: '#24457c',
    skyMid: '#8a8fb8',
    skyHorizon: '#f4c095',
    fogColor: '#a79bb0',
    fogDensity: 0.0105,
    keyColor: '#ffd9b0',
    keyIntensity: 3.1,
    keyPosition: [-16, 11, 16],
    hemiSky: '#a8cbf5',
    hemiGround: '#594c5c',
    hemiIntensity: 1.25,
    rimColor: '#ffd0c4',
    rimIntensity: 1.0,
    starOpacity: 0.28,
    cloudColor: '#f2c8b6',
    cloudShadow: '#5e6b92',
    sunColor: '#fff0cc',
    sunDir: [-0.62, 0.28, -0.73],
  },
  golden: {
    label: 'Golden',
    skyTop: '#1f4f85',
    skyMid: '#5a8eb8',
    skyHorizon: '#f2d399',
    fogColor: '#8ba4ba',
    fogDensity: 0.009,
    keyColor: '#fff0cc',
    keyIntensity: 3.3,
    keyPosition: [16, 20, 12],
    hemiSky: '#b7daf7',
    hemiGround: '#63533d',
    hemiIntensity: 1.35,
    rimColor: '#ffd9a0',
    rimIntensity: 1.1,
    starOpacity: 0.08,
    cloudColor: '#fae8cc',
    cloudShadow: '#5d7a99',
    sunColor: '#fff8de',
    sunDir: [0.46, 0.56, -0.68],
  },
  midnight: {
    label: 'Midnight',
    skyTop: '#040814',
    skyMid: '#0d1b38',
    skyHorizon: '#1e3a60',
    fogColor: '#0e192e',
    fogDensity: 0.012,
    keyColor: '#bcd6ff',
    keyIntensity: 2.35,
    keyPosition: [-14, 18, 12],
    hemiSky: '#4a70b0',
    hemiGround: '#1a1e30',
    hemiIntensity: 0.9,
    rimColor: '#f0b86e',
    rimIntensity: 1.4,
    starOpacity: 1.0,
    cloudColor: '#3d5885',
    cloudShadow: '#0a1224',
    sunColor: '#dbe9ff',
    sunDir: [-0.52, 0.45, -0.72],
  },
};

export const PLANET_DEFS = [
  {
    id: 'mercury',
    name: 'Mercury',
    summary: 'Cratered Rocky World · 1st from the Sun',
    radius: 1.65,
    size: 0.16,
    speed: 0.92,
    phase: 0.3,
    inclination: 0.09,
    bobAmp: 0.05,
    color: '#9c968e',
    accent: '#c8c2b8',
  },
  {
    id: 'venus',
    name: 'Venus',
    summary: 'Golden Cloud World · 2nd from the Sun',
    radius: 2.25,
    size: 0.24,
    speed: 0.72,
    phase: 1.6,
    inclination: -0.06,
    bobAmp: 0.07,
    color: '#d9b37c',
    accent: '#f5dcad',
  },
  {
    id: 'earth',
    name: 'Earth',
    summary: 'Ocean World & Moon · 3rd from the Sun',
    radius: 2.95,
    size: 0.27,
    speed: 0.56,
    phase: 2.85,
    inclination: 0.04,
    bobAmp: 0.08,
    color: '#2c6fb8',
    accent: '#7cd4ff',
  },
  {
    id: 'mars',
    name: 'Mars',
    summary: 'Rust Desert World · 4th from the Sun',
    radius: 3.65,
    size: 0.22,
    speed: 0.44,
    phase: 4.15,
    inclination: -0.08,
    bobAmp: 0.09,
    color: '#c45b3b',
    accent: '#eb906e',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    summary: 'Great Red Spot Giant · 5th from the Sun',
    radius: 4.85,
    size: 0.52,
    speed: 0.30,
    phase: 0.85,
    inclination: 0.05,
    bobAmp: 0.12,
    color: '#c89d72',
    accent: '#ecd3b2',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    summary: 'Iconic Ringed Giant · 6th from the Sun',
    radius: 6.25,
    size: 0.44,
    speed: 0.22,
    phase: 3.6,
    inclination: -0.1,
    bobAmp: 0.14,
    color: '#d9c08e',
    accent: '#f4e5c0',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    summary: 'Tilted Ice Giant · 7th from the Sun',
    radius: 7.45,
    size: 0.34,
    speed: 0.16,
    phase: 5.1,
    inclination: 0.13,
    bobAmp: 0.16,
    color: '#7cd1dc',
    accent: '#c0f2f7',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    summary: 'Deep Cobalt Ice Giant · 8th from the Sun',
    radius: 8.6,
    size: 0.33,
    speed: 0.12,
    phase: 1.95,
    inclination: -0.12,
    bobAmp: 0.18,
    color: '#2e58c4',
    accent: '#7ea8ff',
  },
];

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
 * and optional exploded-view radial expansion.
 * @param {{ radius: number, speed: number, phase: number, inclination: number, bobAmp: number }} orbit
 * @param {number} time
 * @param {number} explodeFactor 0 = assembled, 1 = expanded
 * @returns {[number, number, number]}
 */
export function computeOrbitPosition(orbit, time, explodeFactor = 0) {
  const expand = 1 + Math.max(0, Math.min(1, explodeFactor)) * 0.42;
  const r = orbit.radius * expand;
  const angle = time * orbit.speed + orbit.phase;
  const flatX = Math.cos(angle) * r;
  const flatZ = Math.sin(angle) * r;
  const tiltedY = flatZ * Math.sin(orbit.inclination);
  const tiltedZ = flatZ * Math.cos(orbit.inclination);
  const bob = Math.sin(time * (orbit.speed * 2.1) + orbit.phase) * orbit.bobAmp;
  const lift = Math.max(0, Math.min(1, explodeFactor)) * 1.15;
  return [flatX, tiltedY + bob + lift, tiltedZ];
}

/**
 * Computes the vertical exploded-view offset for a layered astrolabe ring.
 * @param {number} ringIndex
 * @param {number} totalRings
 * @param {number} explodeFactor
 * @returns {number}
 */
export function computeRingExplodeOffset(ringIndex, totalRings, explodeFactor) {
  const center = (totalRings - 1) / 2;
  const factor = Math.max(0, Math.min(1, explodeFactor));
  const value = (ringIndex - center) * 1.45 * factor;
  return value === 0 ? 0 : value;
}

/**
 * Computes articulated wing flap angle for sky gliders.
 * @param {number} time
 * @param {number} freq
 * @param {number} phase
 * @returns {number} radians
 */
export function computeWingFlap(time, freq, phase) {
  return Math.sin(time * freq + phase) * 0.52 + 0.08 * Math.sin(time * freq * 2 + phase);
}

/**
 * Clamps and snaps the animation speed multiplier from UI slider input.
 * @param {number} raw
 * @returns {number}
 */
export function clampSpeed(raw) {
  if (!Number.isFinite(raw)) return 1.0;
  return Math.round(Math.max(0, Math.min(3, raw)) * 10) / 10;
}

/**
 * Computes canvas pixel dimensions so header + canvas + footer fit the viewport cleanly.
 * @param {number} viewportWidth
 * @param {number} viewportHeight
 * @param {number} headerHeight
 * @param {number} footerHeight
 * @returns {{ width: number, height: number }}
 */
export function computeCanvasSize(viewportWidth, viewportHeight, headerHeight, footerHeight) {
  const width = Math.max(200, Math.floor(viewportWidth));
  const reserved = Math.max(0, Math.ceil(headerHeight)) + Math.max(0, Math.ceil(footerHeight)) + 4;
  const height = Math.max(200, Math.floor(viewportHeight - reserved));
  return {width, height};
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
export function computePulseState(age, duration = 1.45) {
  if (age < 0 || age >= duration) {
    return { active: false, progress: 1, scale: 1, opacity: 0 };
  }
  const p = age / duration;
  const eased = 1 - Math.pow(1 - p, 3);
  return {
    active: true,
    progress: p,
    scale: 1 + eased * 13.5,
    opacity: (1 - p) * (1 - p) * 0.9,
  };
}
