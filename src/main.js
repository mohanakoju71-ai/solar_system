import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ASTEROID_BELT,
  BODY_SOUND_PROFILES,
  CAMERA_PRESETS,
  EXTRA_BODIES,
  JUPITER_MOONS,
  KUIPER_BELT,
  LIGHTING_MOODS,
  PLANET_DEFS,
  SATURN_MOONS,
  SUN_DATA,
  TOUR_DWELL_SECONDS,
  TOUR_ORDER,
  TIME_TRAVEL,
  VIEW_CARDS,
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
  getAdjacentBodyId,
  getBodyById,
  yearOffsetToSimTime,
} from './math.js';

// Pre-allocated scratch math objects (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _vec3c = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _pointer = new THREE.Vector2();
const _color = new THREE.Color();
const _dummy = new THREE.Object3D();

const TRAIL_SEGMENTS = 56;
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Generates a soft radial glow texture for stars, solar corona, coma, and dust sprites.
 */
function makeRadialGlowTexture(innerRgba, midRgba, outerRgba = 'rgba(0,0,0,0)') {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, innerRgba);
    g.addColorStop(0.28, midRgba);
    g.addColorStop(1.0, outerRgba);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates rich procedural surface textures for all 8 planets plus dwarf planets Ceres and Pluto.
 */
function createPlanetTexture(def) {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const rng = createSeededRng(def.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17));

  if (def.id === 'mercury') {
    ctx.fillStyle = '#928a82';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i += 1) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 2 + rng() * 14;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(62,56,52,0.42)' : 'rgba(196,188,176,0.28)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(218,210,198,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  } else if (def.id === 'venus') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c89b62');
    g.addColorStop(0.5, '#f0d49c');
    g.addColorStop(1, '#ba884e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 5) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,238,196,0.24)' : 'rgba(156,104,48,0.22)';
      ctx.fillRect(0, y, w, 3 + rng() * 7);
    }
    for (let i = 0; i < 24; i += 1) {
      ctx.fillStyle = 'rgba(255,244,212,0.12)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 40 + rng() * 80, 6 + rng() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.id === 'earth') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#184488');
    g.addColorStop(0.5, '#1e68b8');
    g.addColorStop(1, '#123670');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i += 1) {
      ctx.fillStyle = rng() > 0.28 ? '#3d8f56' : '#a89660';
      const x = rng() * w;
      const y = 32 + rng() * (h - 64);
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + rng() * 38, 10 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,248,255,0.92)';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 18, w, 18);
  } else if (def.id === 'mars') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9c4228');
    g.addColorStop(0.5, '#d46842');
    g.addColorStop(1, '#843420');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 95; i += 1) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(98,34,18,0.34)' : 'rgba(235,148,108,0.28)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 8 + rng() * 28, 4 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(248,242,235,0.88)';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillRect(0, h - 10, w, 10);
  } else if (def.id === 'ceres') {
    ctx.fillStyle = '#7e7a74';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i += 1) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(54,50,48,0.45)' : 'rgba(164,160,152,0.3)';
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 3 + rng() * 16, 0, Math.PI * 2);
      ctx.fill();
    }
    // Bright Occator Crater salt spots
    ctx.fillStyle = 'rgba(240,245,255,0.92)';
    ctx.beginPath();
    ctx.arc(w * 0.44, h * 0.42, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w * 0.47, h * 0.44, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.id === 'jupiter') {
    const bands = ['#8d6446', '#e2ccb0', '#b8845a', '#f2e0c4', '#9e6244', '#ebd3b2', '#aa7c56', '#d8b48e'];
    let y = 0;
    let idx = 0;
    while (y < h) {
      const bh = 10 + rng() * 20;
      ctx.fillStyle = bands[idx % bands.length];
      ctx.fillRect(0, y, w, bh);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,244,224,0.18)' : 'rgba(92,52,32,0.18)';
      for (let s = 0; s < 5; s += 1) {
        ctx.beginPath();
        ctx.ellipse(rng() * w, y + bh * 0.5, 22 + rng() * 48, bh * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      y += bh;
      idx += 1;
    }
    ctx.fillStyle = '#c85432';
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.62, 34, 17, 0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e88b5a';
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.62, 21, 9, 0.04, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.id === 'saturn') {
    const bands = ['#b89b66', '#ecdbb4', '#cab07c', '#f8ebd0', '#bda06e', '#e2cca0'];
    let y = 0;
    let idx = 0;
    while (y < h) {
      const bh = 8 + rng() * 14;
      ctx.fillStyle = bands[idx % bands.length];
      ctx.fillRect(0, y, w, bh);
      y += bh;
      idx += 1;
    }
  } else if (def.id === 'uranus') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#5dbec8');
    g.addColorStop(0.45, '#9cecf0');
    g.addColorStop(1, '#4caab8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 14) {
      ctx.fillStyle = 'rgba(224,252,255,0.12)';
      ctx.fillRect(0, y, w, 6);
    }
  } else if (def.id === 'pluto') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#9e7a64');
    g.addColorStop(0.5, '#d6b494');
    g.addColorStop(1, '#845848');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i += 1) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(92,48,36,0.34)' : 'rgba(232,208,184,0.28)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 10 + rng() * 34, 6 + rng() * 16, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Iconic pale nitrogen-ice heart (Tombaugh Regio)
    ctx.fillStyle = 'rgba(246,238,224,0.88)';
    ctx.beginPath();
    ctx.ellipse(w * 0.46, h * 0.5, 28, 30, -0.35, 0, Math.PI * 2);
    ctx.ellipse(w * 0.53, h * 0.52, 26, 28, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.41, h * 0.55);
    ctx.lineTo(w * 0.49, h * 0.72);
    ctx.lineTo(w * 0.57, h * 0.56);
    ctx.closePath();
    ctx.fill();
  } else {
    // Neptune
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1e3c9c');
    g.addColorStop(0.5, '#3466dc');
    g.addColorStop(1, '#182c7c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i += 1) {
      ctx.fillStyle = rng() > 0.45 ? 'rgba(138,186,255,0.22)' : 'rgba(16,32,96,0.34)';
      ctx.fillRect(0, rng() * h, w, 3 + rng() * 8);
    }
    ctx.fillStyle = 'rgba(12,24,72,0.55)';
    ctx.beginPath();
    ctx.ellipse(w * 0.42, h * 0.56, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a soft swirling cloud layer texture for Earth.
 */
function createEarthCloudTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const rng = createSeededRng(331999);
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 110; i += 1) {
    const x = rng() * w;
    const y = 18 + rng() * (h - 36);
    const rx = 18 + rng() * 52;
    const ry = 5 + rng() * 14;
    ctx.fillStyle = `rgba(244,250,255,${(0.18 + rng() * 0.34).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rng() - 0.5) * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Creates a glowing night-side golden city-lights mask for Earth.
 */
function createEarthCityLightsTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const rng = createSeededRng(90210);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  for (let cl = 0; cl < 42; cl += 1) {
    const cx = rng() * w;
    const cy = 42 + rng() * (h - 84);
    const count = 8 + Math.floor(rng() * 16);
    for (let i = 0; i < count; i += 1) {
      const px = cx + (rng() - 0.5) * 32;
      const py = cy + (rng() - 0.5) * 16;
      const r = 0.8 + rng() * 1.9;
      ctx.fillStyle = rng() > 0.3 ? 'rgba(255,214,120,0.92)' : 'rgba(255,168,84,0.82)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-resolution radial ring texture for Saturn (C, B, Cassini Division, A, Encke Gap, F rings).
 */
function createSaturnRingTexture() {
  const w = 1024;
  const h = 1;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const rng = createSeededRng(55219);
  const img = ctx.createImageData(w, h);
  for (let x = 0; x < w; x += 1) {
    const t = x / (w - 1);
    let r = 225;
    let g = 198;
    let b = 152;
    let a = 0;
    const fine = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 95) + (rng() - 0.5) * 0.08;

    if (t > 0.03 && t < 0.18) {
      a = 0.24 * fine;
      r = 166; g = 148; b = 122;
    } else if (t >= 0.18 && t < 0.56) {
      const ridge = 0.72 + 0.28 * Math.sin((t - 0.18) * 32);
      a = Math.min(0.95, 0.88 * fine * ridge);
      r = 244; g = 222; b = 178;
    } else if (t >= 0.56 && t < 0.635) {
      a = 0.04;
    } else if (t >= 0.635 && t < 0.875) {
      if (t > 0.81 && t < 0.825) {
        a = 0.06;
      } else {
        a = 0.66 * fine;
        r = 222; g = 204; b = 170;
      }
    } else if (t > 0.91 && t < 0.945) {
      a = 0.34 * fine;
      r = 238; g = 222; b = 196;
    }
    const i = x * 4;
    img.data[i] = r;
    img.data[i + 1] = g;
    img.data[i + 2] = b;
    img.data[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Custom ShaderMaterial for Saturn's rings that casts a sharp planet umbra shadow
 * directly away from the Sun at (0,0,0).
 */
function createSaturnRingShadowMaterial(ringTex, planetRadius) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uRingMap: { value: ringTex },
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetPos: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetRadius: { value: planetRadius },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform sampler2D uRingMap;
      uniform vec3 uSunPos;
      uniform vec3 uPlanetPos;
      uniform float uPlanetRadius;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vec4 tex = texture2D(uRingMap, vUv);
        if (tex.a < 0.01) discard;
        vec3 toSun = normalize(uSunPos - vWorldPos);
        vec3 rel = vWorldPos - uPlanetPos;
        float proj = dot(rel, toSun);
        float shadow = 1.0;
        if (proj < 0.0) {
          vec3 closest = rel - toSun * proj;
          float d = length(closest);
          shadow = smoothstep(uPlanetRadius * 0.92, uPlanetRadius * 1.06, d);
        }
        vec3 lit = tex.rgb * mix(0.08, 1.08, shadow);
        gl_FragColor = vec4(lit, tex.a * 0.95);
      }
    `,
  });
}

/**
 * Swirling deep-space galaxy nebula dome shader with dense cosmic dust & twinkling stars.
 */
function createGalaxySkyDome(mood) {
  const geo = new THREE.SphereGeometry(310, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(mood.skyTop) },
      uMidColor: { value: new THREE.Color(mood.skyMid) },
      uHorizonColor: { value: new THREE.Color(mood.skyHorizon) },
      uNebulaA: { value: new THREE.Color(mood.nebulaA) },
      uNebulaB: { value: new THREE.Color(mood.nebulaB) },
      uDustTint: { value: new THREE.Color(mood.dustTint) },
      uStarOpacity: { value: mood.starOpacity },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uNebulaA;
      uniform vec3 uNebulaB;
      uniform vec3 uDustTint;
      uniform float uStarOpacity;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float bandAxis = dot(dir, normalize(vec3(0.35, 0.68, -0.64)));
        float milkyBand = exp(-bandAxis * bandAxis * 6.2);

        vec3 baseCol = mix(uTopColor, uMidColor, abs(dir.x * 0.5 + dir.z * 0.5));
        baseCol = mix(baseCol, uHorizonColor, milkyBand * 0.52);

        vec2 sphereUv = vec2(atan(dir.z, dir.x) * 1.65, dir.y * 3.1);
        float n1 = fbm(sphereUv * 1.2 + vec2(uTime * 0.008, -uTime * 0.004));
        float n2 = fbm(sphereUv * 2.25 - vec2(uTime * 0.006, uTime * 0.005) + n1 * 1.45);
        float dustRift = smoothstep(0.45, 0.78, fbm(sphereUv * 3.4 + vec2(4.2, -1.7)));

        float nebMaskA = smoothstep(0.34, 0.86, n1) * (0.28 + 0.72 * milkyBand);
        float nebMaskB = smoothstep(0.42, 0.90, n2) * (0.24 + 0.76 * milkyBand);

        vec3 col = baseCol;
        col += uNebulaA * nebMaskA * 0.62;
        col += uNebulaB * nebMaskB * 0.54;
        col += uDustTint * pow(milkyBand, 2.4) * n2 * 0.34;
        col *= (1.0 - dustRift * milkyBand * 0.38);

        vec2 starUv = vec2(atan(dir.z, dir.x) * 28.0, asin(clamp(dir.y, -1.0, 1.0)) * 28.0);
        vec2 cell = floor(starUv);
        vec2 local = fract(starUv) - 0.5;
        float rnd = hash21(cell);
        vec2 offset = (vec2(hash21(cell + 17.3), hash21(cell + 43.7)) - 0.5) * 0.54;
        float d = length(local - offset);
        float starMask = smoothstep(0.082, 0.01, d) * step(0.82, rnd);
        float twinkle = 0.68 + 0.32 * sin(uTime * (1.9 + fract(rnd * 37.0) * 2.8) + rnd * 62.0);
        vec3 starTint = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.9, 0.74), fract(rnd * 19.3));
        col += starTint * starMask * twinkle * uStarOpacity * 1.55;

        vec2 fineUv = vec2(atan(dir.z, dir.x) * 62.0, asin(clamp(dir.y, -1.0, 1.0)) * 62.0);
        vec2 fCell = floor(fineUv);
        vec2 fLocal = fract(fineUv) - 0.5;
        float fRnd = hash21(fCell + 91.2);
        float fd = length(fLocal - (vec2(hash21(fCell + 5.1), hash21(fCell + 21.8)) - 0.5) * 0.45);
        float fineMask = smoothstep(0.095, 0.018, fd) * step(0.86 - milkyBand * 0.14, fRnd);
        col += mix(vec3(0.78, 0.86, 1.0), uDustTint, 0.4) * fineMask * uStarOpacity * 0.72;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), material: mat };
}

/**
 * 3D volumetric drifting galaxy starfield & glowing cosmic dust cloud.
 */
function createStarfieldAndDust() {
  const count = 3800;
  const rng = createSeededRng(774123);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    const inBand = rng() < 0.45;
    const r = 52 + rng() * 165;
    const theta = rng() * Math.PI * 2;
    const phi = inBand ? Math.PI / 2 + (rng() - 0.5) * 0.58 : Math.acos(2 * rng() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) * (inBand ? 1.4 : 1.0);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = rng();
    if (tint < 0.34) _color.set('#cce4ff');
    else if (tint < 0.66) _color.set('#ffffff');
    else if (tint < 0.84) _color.set('#ffe2b2');
    else _color.set('#dcb8ff');
    const brightness = 0.5 + rng() * 0.5;
    colors[i * 3] = _color.r * brightness;
    colors[i * 3 + 1] = _color.g * brightness;
    colors[i * 3 + 2] = _color.b * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const starTex = makeRadialGlowTexture('rgba(255,255,255,1.0)', 'rgba(200,224,255,0.42)');
  const mat = new THREE.PointsMaterial({
    size: 0.96,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}

/**
 * Subtle foreground & mid-space animated bokeh stardust specks that drift softly
 * across the Solar System to add parallax depth and deeper space contrast.
 */
function createAnimatedStardust() {
  const count = 420;
  const rng = createSeededRng(314159);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = 14 + rng() * 88;
    const theta = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * 44;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * r;
    const cPick = rng();
    if (cPick < 0.36) _color.set('#b8d8ff');
    else if (cPick < 0.68) _color.set('#ffe2a8');
    else if (cPick < 0.86) _color.set('#d8b8ff');
    else _color.set('#8ff2ff');
    const b = 0.25 + rng() * 0.45;
    colors[i * 3] = _color.r * b;
    colors[i * 3 + 1] = _color.g * b;
    colors[i * 3 + 2] = _color.b * b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const tex = makeRadialGlowTexture('rgba(255,255,255,0.9)', 'rgba(180,210,255,0.22)');
  const mat = new THREE.PointsMaterial({
    size: 0.44,
    map: tex,
    vertexColors: true,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}

/**
 * Generates crisp procedural textures for Jupiter's Galilean moons & Saturn's major moons.
 */
function createMoonTexture(moonId) {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const rng = createSeededRng(moonId.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 77));

  if (moonId === 'io') {
    ctx.fillStyle = '#e5bd38';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i += 1) {
      const r = 4 + rng() * 16;
      const pick = rng();
      ctx.fillStyle = pick < 0.35 ? 'rgba(204,102,24,0.65)' : pick < 0.7 ? 'rgba(250,232,128,0.6)' : 'rgba(92,38,16,0.55)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, r, r * (0.6 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing volcanic calderas
    for (let i = 0; i < 14; i += 1) {
      const vx = rng() * w;
      const vy = 16 + rng() * (h - 32);
      ctx.fillStyle = '#28100a';
      ctx.beginPath();
      ctx.arc(vx, vy, 2.2 + rng() * 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6a18';
      ctx.beginPath();
      ctx.arc(vx, vy, 1.3 + rng() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (moonId === 'europa') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#eef4f8');
    g.addColorStop(0.5, '#dce2e4');
    g.addColorStop(1, '#e8eef2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Iconic reddish-brown tectonic ice fractures (lineae)
    for (let i = 0; i < 36; i += 1) {
      ctx.strokeStyle = rng() > 0.4 ? 'rgba(164,98,68,0.52)' : 'rgba(116,138,164,0.34)';
      ctx.lineWidth = 0.6 + rng() * 1.5;
      ctx.beginPath();
      const sx = rng() * w;
      const sy = rng() * h;
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + (rng() - 0.5) * 90, sy + (rng() - 0.5) * 50, sx + (rng() - 0.5) * 140, sy + (rng() - 0.5) * 70);
      ctx.stroke();
    }
  } else if (moonId === 'ganymede') {
    ctx.fillStyle = '#9c9286';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 48; i += 1) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(72,62,56,0.48)' : 'rgba(198,192,182,0.42)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 6 + rng() * 24, 4 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (moonId === 'callisto') {
    ctx.fillStyle = '#5a5046';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 85; i += 1) {
      ctx.fillStyle = rng() > 0.25 ? 'rgba(42,36,30,0.48)' : 'rgba(218,204,180,0.55)';
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 1.2 + rng() * 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (moonId === 'titan') {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c67e30');
    g.addColorStop(0.5, '#e6a84c');
    g.addColorStop(1, '#a86424');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 10) {
      ctx.fillStyle = 'rgba(255,220,148,0.16)';
      ctx.fillRect(0, y, w, 4);
    }
  } else if (moonId === 'enceladus') {
    ctx.fillStyle = '#f2f7fc';
    ctx.fillRect(0, 0, w, h);
    // Faint cyan tiger-stripe cracks near south pole
    for (let i = 0; i < 8; i += 1) {
      ctx.strokeStyle = 'rgba(116,192,248,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(w * 0.15 + i * 24, h * 0.78);
      ctx.quadraticCurveTo(w * 0.18 + i * 24, h * 0.88, w * 0.12 + i * 24, h * 0.96);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#b8bab8';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 45; i += 1) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(92,94,98,0.4)' : 'rgba(220,224,228,0.4)';
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 1.5 + rng() * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Animated Great Red Spot & swirling atmospheric vortex shell wrapped over Jupiter.
 */
function createJupiterStormShell(radius) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // Wrap around Jupiter's Great Red Spot zone (matches procedural texture spot near u=0.62, v=0.38)
        float dx = vUv.x - 0.62;
        if (dx > 0.5) dx -= 1.0;
        if (dx < -0.5) dx += 1.0;
        float dy = vUv.y - 0.38;
        vec2 p = vec2(dx * 12.0, dy * 17.5);
        float r = length(p);

        // Swirling zonal jet stream ripples across mid-latitudes
        float bandNoise = noise(vec2(vUv.x * 16.0 - uTime * 0.14, vUv.y * 28.0));
        float bandShimmer = smoothstep(0.42, 0.85, bandNoise) * smoothstep(0.08, 0.35, vUv.y) * smoothstep(0.92, 0.65, vUv.y);
        vec3 jetCol = mix(vec3(0.95, 0.82, 0.64), vec3(0.76, 0.44, 0.28), noise(vec2(vUv.y * 18.0, uTime * 0.08)));

        // Rotating anticyclonic Great Red Spot vortex
        float angle = atan(p.y, p.x) - uTime * 0.85 * exp(-r * 0.85) + r * 2.8;
        float spiral = 0.5 + 0.5 * sin(angle * 3.0 + noise(vec2(r * 4.0, angle)) * 2.2);
        float spotMask = 1.0 - smoothstep(0.32, 1.02, r);
        vec3 spotCol = mix(vec3(0.78, 0.22, 0.12), vec3(0.98, 0.56, 0.34), spiral * (1.0 - r * 0.55));
        spotCol = mix(spotCol, vec3(0.98, 0.84, 0.68), smoothstep(0.72, 0.96, r) * 0.42);

        vec3 col = mix(jetCol, spotCol, spotMask);
        float alpha = max(spotMask * 0.78, bandShimmer * 0.22);
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return {
    mesh: new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 36), mat),
    mat,
  };
}

/**
 * Iconic rotating 6-sided hexagonal polar jet stream storm wrapped smoothly
 * across Saturn's curved north polar sphere cap (zero flat floating rim).
 */
function createSaturnHexagonStorm(planetRadius) {
  const geo = new THREE.SphereGeometry(planetRadius * 1.009, 48, 36);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vLocalDir;
      void main() {
        vLocalDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vLocalDir;
      void main() {
        if (vLocalDir.y < 0.72) discard;
        // Stereographic-like polar projection onto the curved north cap
        vec2 p = vLocalDir.xz * 2.15;
        float r = length(p);
        if (r > 1.05) discard;
        float a = atan(p.y, p.x) + uTime * 0.24;
        float seg = 3.14159265 / 3.0;
        float hexD = cos(mod(a, seg) - seg * 0.5) * r;
        float ring = exp(-pow((hexD - 0.60) * 9.5, 2.0));
        float innerHex = exp(-pow((hexD - 0.39) * 11.0, 2.0));
        float eye = 1.0 - smoothstep(0.05, 0.20, r);
        float capFade = smoothstep(0.72, 0.84, vLocalDir.y);
        vec3 col = mix(vec3(0.14, 0.36, 0.48), vec3(0.32, 0.86, 0.90), ring * 0.82 + innerHex * 0.42);
        col = mix(col, vec3(0.95, 0.80, 0.50), eye * 0.72 + ring * 0.28);
        float alpha = (ring * 0.82 + innerHex * 0.46 + eye * 0.62) * capFade;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), mat };
}

/**
 * Generates a bright tapered shooting-star streak texture for dramatic meteor showers.
 */
function createMeteorStreakTexture() {
  const w = 256;
  const h = 32;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0.0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(130,210,255,0.28)');
    g.addColorStop(0.86, 'rgba(255,238,186,0.85)');
    g.addColorStop(0.96, 'rgba(255,255,255,1.0)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.quadraticCurveTo(w * 0.75, h * 0.34, w * 0.95, h * 0.22);
    ctx.lineTo(w, h * 0.5);
    ctx.lineTo(w * 0.95, h * 0.78);
    ctx.quadraticCurveTo(w * 0.75, h * 0.66, 0, h * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a soft south-polar cryovolcanic water-ice geyser plume spraying off Enceladus.
 */
function createEnceladusPlume(radius) {
  const count = 48;
  const rng = createSeededRng(50502);
  const pos = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    seeds.push({
      phase: rng(),
      spreadX: (rng() - 0.5) * 0.09,
      spreadZ: (rng() - 0.5) * 0.09,
      len: 0.26 + rng() * 0.24,
    });
    pos[i * 3] = 0;
    pos[i * 3 + 1] = -radius;
    pos[i * 3 + 2] = 0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.085,
    map: makeRadialGlowTexture('rgba(230,248,255,0.95)', 'rgba(130,218,255,0.38)'),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  return { points: new THREE.Points(geo, mat), geo, seeds, radius };
}

/**
 * 6 stylized constellation star patterns wrapped around the outer celestial sphere.
 */
function createConstellations() {
  const group = new THREE.Group();
  const radius = 178;
  const patterns = [
    { yaw: 0.4, pitch: 0.25, stars: [[-10, 12], [9, 10], [-3, 0], [0, -1], [3, -2], [-9, -13], [10, -12]], edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]] },
    { yaw: -0.95, pitch: 0.48, stars: [[-16, 4], [-8, -6], [0, 2], [8, -7], [16, 5]], edges: [[0, 1], [1, 2], [2, 3], [3, 4]] },
    { yaw: 1.9, pitch: 0.4, stars: [[-18, 6], [-10, 8], [-3, 3], [2, -2], [2, -10], [12, -10], [13, -1]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
    { yaw: 3.15, pitch: 0.28, stars: [[0, 16], [0, 3], [0, -14], [-14, 3], [14, 3]], edges: [[0, 1], [1, 2], [3, 1], [1, 4]] },
    { yaw: -2.25, pitch: 0.16, stars: [[-12, -8], [4, -8], [12, -2], [6, 6], [1, 12], [-6, 10], [-4, 2]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3], [6, 0]] },
    { yaw: -0.25, pitch: -0.32, stars: [[-12, 10], [-4, 5], [2, 0], [5, -7], [1, -13], [-5, -14], [-8, -9]], edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]] },
  ];

  const linePositions = [];
  const starPositions = [];

  patterns.forEach((pat) => {
    const worldPts = pat.stars.map(([sx, sy]) => {
      const a = pat.yaw + sx * 0.015;
      const p = pat.pitch + sy * 0.015;
      return new THREE.Vector3(
        radius * Math.cos(p) * Math.sin(a),
        radius * Math.sin(p),
        radius * Math.cos(p) * Math.cos(a)
      );
    });
    worldPts.forEach((pt) => starPositions.push(pt.x, pt.y, pt.z));
    pat.edges.forEach(([a, b]) => {
      const pa = worldPts[a];
      const pb = worldPts[b];
      linePositions.push(pa.x, pa.y, pa.z, pb.x, pb.y, pb.z);
    });
  });

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: '#8ec4ff',
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    size: 3.4,
    map: makeRadialGlowTexture('rgba(255,255,255,1)', 'rgba(165,212,255,0.55)'),
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.Points(starGeo, starMat));

  return { group, lineMat };
}

/**
 * Builds the blazing animated Sun with granulation shader, soft BackSide corona halo,
 * solar glow sprite, and 6 erupting plasma prominence flare loops.
 */
function buildSun(interactables) {
  const sunGroup = new THREE.Group();
  sunGroup.name = 'sun-root';

  const sunUniforms = { uTime: { value: 0 } };
  const sunMat = new THREE.ShaderMaterial({
    uniforms: sunUniforms,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z
        );
      }

      void main() {
        vec3 p = normalize(vPos) * 3.8;
        float n1 = noise(p + vec3(uTime * 0.18, -uTime * 0.12, uTime * 0.08));
        float n2 = noise(p * 2.4 - vec3(uTime * 0.25, uTime * 0.14, -uTime * 0.1));
        float plasma = clamp(n1 * 0.6 + n2 * 0.4, 0.0, 1.0);
        float limb = max(0.0, dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)));

        vec3 darkSpot = vec3(0.72, 0.22, 0.04);
        vec3 midCol = vec3(1.0, 0.62, 0.14);
        vec3 hotCore = vec3(1.0, 0.96, 0.78);
        vec3 col = mix(darkSpot, midCol, smoothstep(0.22, 0.72, plasma));
        col = mix(col, hotCore, smoothstep(0.62, 0.98, plasma) * 0.85 + pow(limb, 3.0) * 0.28);
        col += vec3(1.0, 0.48, 0.12) * pow(1.0 - limb, 2.2) * 0.65;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_DATA.size, 48, 36), sunMat);
  sunMesh.userData = { bodyId: 'sun', name: SUN_DATA.name };
  sunGroup.add(sunMesh);
  interactables.push(sunMesh);

  const coronaUniforms = { uTime: { value: 0 } };
  const coronaMat = new THREE.ShaderMaterial({
    uniforms: coronaUniforms,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        float viewFacing = max(0.0, -dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)));
        float falloff = pow(viewFacing, 3.2);
        float pulse = 0.88 + 0.12 * sin(uTime * 2.1 + vPos.y * 1.3 + vPos.x * 0.9);
        vec3 col = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.84, 0.42), pow(viewFacing, 1.5));
        gl_FragColor = vec4(col, falloff * 0.78 * pulse);
      }
    `,
  });
  sunGroup.add(new THREE.Mesh(new THREE.SphereGeometry(SUN_DATA.size * 2.15, 36, 24), coronaMat));

  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialGlowTexture('rgba(255,244,200,0.85)', 'rgba(255,152,48,0.28)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.74,
    })
  );
  glowSprite.scale.setScalar(SUN_DATA.size * 6.4);
  sunGroup.add(glowSprite);

  // Subtle multi-spike diffraction lens flare starburst rays around the Sun
  const flareCanvas = document.createElement('canvas');
  flareCanvas.width = 512;
  flareCanvas.height = 512;
  const fCtx = flareCanvas.getContext('2d');
  if (fCtx) {
    fCtx.clearRect(0, 0, 512, 512);
    fCtx.save();
    fCtx.translate(256, 256);
    const rays = [
      { ang: 0, len: 248, w: 6, col: 'rgba(255,232,175,0.58)' },
      { ang: Math.PI / 2, len: 224, w: 5, col: 'rgba(255,232,175,0.48)' },
      { ang: Math.PI / 4, len: 165, w: 3.5, col: 'rgba(180,225,255,0.34)' },
      { ang: -Math.PI / 4, len: 165, w: 3.5, col: 'rgba(180,225,255,0.34)' },
    ];
    rays.forEach((ray) => {
      fCtx.save();
      fCtx.rotate(ray.ang);
      const rg = fCtx.createLinearGradient(-ray.len, 0, ray.len, 0);
      rg.addColorStop(0.0, 'rgba(255,220,160,0)');
      rg.addColorStop(0.45, ray.col);
      rg.addColorStop(0.5, 'rgba(255,250,225,0.92)');
      rg.addColorStop(0.55, ray.col);
      rg.addColorStop(1.0, 'rgba(255,220,160,0)');
      fCtx.fillStyle = rg;
      fCtx.fillRect(-ray.len, -ray.w * 0.5, ray.len * 2, ray.w);
      fCtx.restore();
    });
    const centerGlow = fCtx.createRadialGradient(0, 0, 0, 0, 0, 74);
    centerGlow.addColorStop(0.0, 'rgba(255,248,220,0.68)');
    centerGlow.addColorStop(0.35, 'rgba(255,190,95,0.22)');
    centerGlow.addColorStop(1.0, 'rgba(255,160,60,0)');
    fCtx.fillStyle = centerGlow;
    fCtx.beginPath();
    fCtx.arc(0, 0, 74, 0, Math.PI * 2);
    fCtx.fill();
    fCtx.restore();
  }
  const lensTex = new THREE.CanvasTexture(flareCanvas);
  lensTex.colorSpace = THREE.SRGBColorSpace;
  const lensMat = new THREE.SpriteMaterial({
    map: lensTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.44,
  });
  const lensSprite = new THREE.Sprite(lensMat);
  lensSprite.scale.setScalar(SUN_DATA.size * 11.5);
  sunGroup.add(lensSprite);

  const flares = [];
  const rng = createSeededRng(44108);
  for (let i = 0; i < 6; i += 1) {
    const loopR = 0.55 + rng() * 0.52;
    const tube = 0.045 + rng() * 0.035;
    const flareMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#ff9d3b' : '#ff6824',
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const flareMesh = new THREE.Mesh(new THREE.TorusGeometry(loopR, tube, 8, 28, Math.PI), flareMat);
    const phi = (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.5;
    const elev = (rng() - 0.5) * 1.1;
    const pivot = new THREE.Group();
    pivot.rotation.set(elev, phi, rng() * Math.PI);
    flareMesh.position.set(SUN_DATA.size * 0.94, 0, 0);
    flareMesh.rotation.z = -Math.PI / 2;
    pivot.add(flareMesh);
    sunGroup.add(pivot);
    flares.push({ mesh: flareMesh, mat: flareMat, pivot, phase: rng() * Math.PI * 2, speed: 0.8 + rng() * 0.9 });
  }

  return { sunGroup, sunUniforms, coronaUniforms, glowSprite, lensSprite, lensMat, flares };
}

/**
 * Earth's specialized night-side golden city-lights shell shader facing away from the Sun at (0,0,0).
 */
function createEarthNightLightsMaterial(cityTex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uCityMap: { value: cityTex },
      uSunDir: { value: new THREE.Vector3(-1, 0, 0) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uCityMap;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      void main() {
        float nightMask = smoothstep(0.14, -0.26, dot(normalize(vWorldNormal), normalize(uSunDir)));
        vec3 cities = texture2D(uCityMap, vUv).rgb;
        gl_FragColor = vec4(cities * 1.85, nightMask * length(cities));
      }
    `,
  });
}

/**
 * Subtle Fresnel atmosphere rim shader around planets.
 */
function createAtmosphereRim(radius, hexColor, strength = 0.52) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(hexColor) },
        uStrength: { value: strength },
      },
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec3 vNormal;
        void main() {
          float rim = pow(clamp(0.66 - dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 3.0);
          gl_FragColor = vec4(uColor, rim * uStrength);
        }
      `,
    })
  );
}

/**
 * Swirling magnetic polar aurora shader shell for Earth, Jupiter, and Saturn.
 */
function createAuroraShell(radius, colorHexA, colorHexB) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorHexA) },
      uColorB: { value: new THREE.Color(colorHexB) },
    },
    vertexShader: `
      varying vec3 vLocalDir;
      varying vec3 vViewNormal;
      void main() {
        vLocalDir = normalize(position);
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vLocalDir;
      varying vec3 vViewNormal;
      void main() {
        float lat = abs(vLocalDir.y);
        float ring = smoothstep(0.66, 0.82, lat) * (1.0 - smoothstep(0.87, 0.97, lat));
        float lon = atan(vLocalDir.z, vLocalDir.x);
        float curtain = 0.55 + 0.45 * sin(lon * 8.0 + uTime * 2.1 + sin(lon * 3.0 - uTime * 1.4) * 1.8);
        float wave = 0.5 + 0.5 * sin(lon * 13.0 - uTime * 3.0 + vLocalDir.y * 6.0);
        float rimBoost = 0.55 + 0.75 * pow(clamp(1.0 - abs(vViewNormal.z), 0.0, 1.0), 1.5);
        vec3 col = mix(uColorA, uColorB, wave * 0.72);
        float alpha = ring * curtain * rimBoost * 0.68;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  return { mesh: new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 28), mat), mat };
}

/**
 * Real-time moon eclipse shadow overlay casting dark umbra + soft penumbra spots
 * onto Earth, Jupiter, and Saturn whenever a moon passes between them and the Sun.
 */
function createMoonEclipseMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
      uMoonPos0: { value: new THREE.Vector3(999, 999, 999) },
      uMoonRad0: { value: 0.0 },
      uMoonPos1: { value: new THREE.Vector3(999, 999, 999) },
      uMoonRad1: { value: 0.0 },
      uMoonPos2: { value: new THREE.Vector3(999, 999, 999) },
      uMoonRad2: { value: 0.0 },
      uMoonPos3: { value: new THREE.Vector3(999, 999, 999) },
      uMoonRad3: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunPos;
      uniform vec3 uMoonPos0;
      uniform float uMoonRad0;
      uniform vec3 uMoonPos1;
      uniform float uMoonRad1;
      uniform vec3 uMoonPos2;
      uniform float uMoonRad2;
      uniform vec3 uMoonPos3;
      uniform float uMoonRad3;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float moonShadow(vec3 wp, vec3 toSun, vec3 moonPos, float moonRad) {
        if (moonRad <= 0.001) return 0.0;
        vec3 toMoon = moonPos - wp;
        float proj = dot(toMoon, toSun);
        if (proj <= 0.0) return 0.0;
        float d = length(toMoon - toSun * proj);
        return 1.0 - smoothstep(moonRad * 0.65, moonRad * 1.45, d);
      }

      void main() {
        vec3 toSun = normalize(uSunPos - vWorldPos);
        float daySide = smoothstep(-0.05, 0.25, dot(normalize(vWorldNormal), toSun));
        if (daySide <= 0.01) discard;
        float s = moonShadow(vWorldPos, toSun, uMoonPos0, uMoonRad0);
        s = max(s, moonShadow(vWorldPos, toSun, uMoonPos1, uMoonRad1));
        s = max(s, moonShadow(vWorldPos, toSun, uMoonPos2, uMoonRad2));
        s = max(s, moonShadow(vWorldPos, toSun, uMoonPos3, uMoonRad3));
        s *= daySide;
        if (s < 0.01) discard;
        gl_FragColor = vec4(0.01, 0.01, 0.03, s * 0.82);
      }
    `,
  });
}

/**
 * Builds all 8 planets with dramatic day/night lighting, Earth clouds/city lights,
 * Saturn ring umbra shadows, moons, guides, and fading comet-like orbit trails.
 */
function buildSolarSystemPlanets(interactables) {
  const group = new THREE.Group();
  const planets = [];
  const orbitGuides = [];
  const saturnRingTex = createSaturnRingTexture();
  const earthCloudTex = createEarthCloudTexture();
  const earthCityTex = createEarthCityLightsTexture();

  PLANET_DEFS.forEach((def) => {
    const guidePts = [];
    for (let i = 0; i <= 128; i += 1) {
      const a = (i / 128) * Math.PI * 2;
      const z = Math.sin(a) * def.radius;
      guidePts.push(new THREE.Vector3(Math.cos(a) * def.radius, z * Math.sin(def.inclination), z * Math.cos(def.inclination)));
    }
    const guideMat = new THREE.LineBasicMaterial({
      color: def.accent,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const guideLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(guidePts), guideMat);
    group.add(guideLine);
    orbitGuides.push({ line: guideLine, mat: guideMat, def });

    const trailPos = new Float32Array(TRAIL_SEGMENTS * 3);
    const trailCol = new Float32Array(TRAIL_SEGMENTS * 3);
    const baseAccent = new THREE.Color(def.accent);
    for (let s = 0; s < TRAIL_SEGMENTS; s += 1) {
      const fade = 1 - s / (TRAIL_SEGMENTS - 1);
      const intensity = fade * fade;
      trailCol[s * 3] = baseAccent.r * intensity;
      trailCol[s * 3 + 1] = baseAccent.g * intensity;
      trailCol[s * 3 + 2] = baseAccent.b * intensity;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    group.add(trailLine);

    const planetRoot = new THREE.Group();
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = def.tilt;
    planetRoot.add(tiltGroup);

    const tex = createPlanetTexture(def);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: tex ? '#ffffff' : def.color,
      roughness: def.id === 'earth' ? 0.58 : 0.78,
      metalness: 0.04,
      emissive: def.color,
      emissiveIntensity: 0.025,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.size, 40, 32), bodyMat);
    mesh.userData = { bodyId: def.id, name: def.name };
    tiltGroup.add(mesh);
    interactables.push(mesh);

    let cloudMesh = null;
    let cityMat = null;
    let saturnRingMat = null;
    let auroraMat = null;
    let eclipseMat = null;
    let stormMat = null;
    let hexagonMat = null;

    if (def.id === 'earth') {
      cityMat = createEarthNightLightsMaterial(earthCityTex);
      tiltGroup.add(new THREE.Mesh(new THREE.SphereGeometry(def.size * 1.008, 36, 28), cityMat));

      cloudMesh = new THREE.Mesh(
        new THREE.SphereGeometry(def.size * 1.028, 36, 28),
        new THREE.MeshStandardMaterial({
          map: earthCloudTex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          roughness: 0.9,
        })
      );
      tiltGroup.add(cloudMesh);
      const earAur = createAuroraShell(def.size * 1.045, '#2effb8', '#48e4ff');
      auroraMat = earAur.mat;
      tiltGroup.add(earAur.mesh);
      eclipseMat = createMoonEclipseMaterial();
      tiltGroup.add(new THREE.Mesh(new THREE.SphereGeometry(def.size * 1.012, 36, 28), eclipseMat));
      tiltGroup.add(createAtmosphereRim(def.size * 1.16, '#5cbaff', 0.64));
    } else if (def.id === 'venus') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.13, '#f7d288', 0.42));
    } else if (def.id === 'mars') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.12, '#ea7b52', 0.3));
    } else if (def.id === 'jupiter') {
      const jupStorm = createJupiterStormShell(def.size * 1.007);
      stormMat = jupStorm.mat;
      // Attach directly to rotating Jupiter mesh so swirling vortex locks onto the Great Red Spot
      mesh.add(jupStorm.mesh);
      const jupAur = createAuroraShell(def.size * 1.036, '#6f8eff', '#e675ff');
      auroraMat = jupAur.mat;
      tiltGroup.add(jupAur.mesh);
      eclipseMat = createMoonEclipseMaterial();
      tiltGroup.add(new THREE.Mesh(new THREE.SphereGeometry(def.size * 1.012, 36, 28), eclipseMat));
      tiltGroup.add(createAtmosphereRim(def.size * 1.1, '#f2d4ae', 0.24));
    } else if (def.id === 'saturn') {
      const hex = createSaturnHexagonStorm(def.size);
      hexagonMat = hex.mat;
      tiltGroup.add(hex.mesh);
      const satAur = createAuroraShell(def.size * 1.036, '#52f0de', '#c486ff');
      auroraMat = satAur.mat;
      tiltGroup.add(satAur.mesh);
      eclipseMat = createMoonEclipseMaterial();
      tiltGroup.add(new THREE.Mesh(new THREE.SphereGeometry(def.size * 1.01, 36, 28), eclipseMat));
    } else if (def.id === 'neptune') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.14, '#5a94ff', 0.52));
    }

    // Saturn sharp radial rings with real-time planet-umbra shadow ShaderMaterial
    if (def.id === 'saturn') {
      const innerR = def.size * 1.28;
      const outerR = def.size * 2.52;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 1);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i += 1) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        uvAttr.setXY(i, (Math.hypot(vx, vy) - innerR) / (outerR - innerR), 0.5);
      }
      saturnRingMat = createSaturnRingShadowMaterial(saturnRingTex, def.size);
      const ringMesh = new THREE.Mesh(ringGeo, saturnRingMat);
      ringMesh.rotation.x = Math.PI / 2;
      tiltGroup.add(ringMesh);
    }

    if (def.id === 'uranus') {
      const uRing = new THREE.Mesh(
        new THREE.RingGeometry(def.size * 1.45, def.size * 1.66, 96),
        new THREE.MeshBasicMaterial({
          color: '#c2f2fa',
          transparent: true,
          opacity: 0.44,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      uRing.rotation.x = Math.PI / 2;
      tiltGroup.add(uRing);
    }

    const moons = [];
    const moonSpecs = [];
    if (def.id === 'earth') moonSpecs.push({ id: 'luna', size: 0.19, dist: 1.48, speed: 2.3, color: '#d4d0c8', phase: 0.4, tilt: 0.02 });
    if (def.id === 'jupiter') {
      JUPITER_MOONS.forEach((jm) => moonSpecs.push({ ...jm, color: '#e6d8bc' }));
    }
    if (def.id === 'saturn') {
      SATURN_MOONS.forEach((sm) => moonSpecs.push({ ...sm, color: '#d8b47c' }));
    }
    if (def.id === 'neptune') moonSpecs.push({ id: 'triton', size: 0.18, dist: 1.9, speed: -1.6, color: '#c8d6ea', phase: 1.2, tilt: 0.18 });

    moonSpecs.forEach((ms) => {
      const moonRoot = new THREE.Group();
      const mTex = ms.id && ms.id !== 'luna' && ms.id !== 'triton' ? createMoonTexture(ms.id) : null;
      const mMat = new THREE.MeshStandardMaterial({
        map: mTex,
        color: mTex ? '#ffffff' : ms.color,
        roughness: ms.id === 'europa' || ms.id === 'enceladus' ? 0.34 : 0.84,
        metalness: ms.id === 'europa' ? 0.14 : 0.04,
        emissive: ms.id === 'io' ? '#ff8a20' : ms.id === 'enceladus' ? '#88d8ff' : '#000000',
        emissiveIntensity: ms.id === 'io' ? 0.14 : ms.id === 'enceladus' ? 0.1 : 0,
      });
      const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(ms.size, 22, 18), mMat);
      moonRoot.add(moonMesh);

      let plume = null;
      if (ms.id === 'titan') {
        // Silky soft radial amber atmospheric haze sprite around Saturn's largest moon
        const hazeTex = makeRadialGlowTexture('rgba(255,204,108,0.52)', 'rgba(228,142,46,0.22)', 'rgba(20,10,4,0)');
        const hazeSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: hazeTex,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            opacity: 0.9,
          })
        );
        hazeSprite.scale.setScalar(ms.size * 3.15);
        moonRoot.add(hazeSprite);
      } else if (ms.id === 'enceladus') {
        plume = createEnceladusPlume(ms.size);
        moonRoot.add(plume.points);
      }

      planetRoot.add(moonRoot);
      moons.push({ mesh: moonRoot, spinMesh: moonMesh, plume, ...ms });
    });

    const selectHalo = new THREE.Mesh(
      new THREE.TorusGeometry(def.size * (def.id === 'saturn' ? 2.75 : 1.55), 0.008, 8, 84),
      new THREE.MeshBasicMaterial({
        color: '#ffe49e',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    selectHalo.rotation.x = Math.PI / 2;
    tiltGroup.add(selectHalo);

    group.add(planetRoot);
    planets.push({
      def,
      root: planetRoot,
      mesh,
      cloudMesh,
      cityMat,
      saturnRingMat,
      auroraMat,
      eclipseMat,
      stormMat,
      hexagonMat,
      moons,
      selectHalo,
      trailGeo,
      trailLine,
      guideMat,
      bodyMat,
    });
  });

  return { group, planets, orbitGuides };
}

/**
 * Builds Dwarf Planets (Ceres, Pluto+Charon), Comet Halley with dual ion+dust tails,
 * and Voyager 1 deep space probe flying past the outer giants.
 */
function buildExtraBodies(interactables) {
  const group = new THREE.Group();
  const entries = {};

  EXTRA_BODIES.forEach((def) => {
    const root = new THREE.Group();

    // Subtle orbit guide ring/ellipse
    const guidePts = [];
    for (let i = 0; i <= 128; i += 1) {
      const a = (i / 128) * Math.PI * 2;
      if (def.id === 'comet') {
        const fakeTime = (a - def.phase) / def.speed;
        const [x, y, z] = computeCometPosition(def, fakeTime, 0);
        guidePts.push(new THREE.Vector3(x, y, z));
      } else {
        const z = Math.sin(a) * def.radius;
        guidePts.push(new THREE.Vector3(Math.cos(a) * def.radius, z * Math.sin(def.inclination), z * Math.cos(def.inclination)));
      }
    }
    const guideMat = new THREE.LineBasicMaterial({
      color: def.accent,
      transparent: true,
      opacity: def.id === 'comet' ? 0.24 : 0.14,
      depthWrite: false,
    });
    const guideLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(guidePts), guideMat);
    group.add(guideLine);

    let mesh = null;
    let bodyMat = null;
    let charon = null;
    let tailGroup = null;
    let beaconMat = null;

    if (def.id === 'ceres' || def.id === 'pluto') {
      const tex = createPlanetTexture(def);
      bodyMat = new THREE.MeshStandardMaterial({
        map: tex,
        color: tex ? '#ffffff' : def.color,
        roughness: 0.84,
        metalness: 0.04,
        emissive: def.color,
        emissiveIntensity: 0.025,
      });
      mesh = new THREE.Mesh(new THREE.SphereGeometry(def.size, 32, 24), bodyMat);
      mesh.userData = { bodyId: def.id, name: def.name };
      root.add(mesh);
      interactables.push(mesh);

      if (def.id === 'pluto') {
        const cMesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 18, 14),
          new THREE.MeshStandardMaterial({ color: '#aba6a2', roughness: 0.88 })
        );
        root.add(cMesh);
        charon = cMesh;
      }
    } else if (def.id === 'comet') {
      // Craggy icy nucleus
      const nucGeo = new THREE.DodecahedronGeometry(def.size * 0.72, 1);
      const posAttr = nucGeo.attributes.position;
      const rng = createSeededRng(19860209);
      for (let i = 0; i < posAttr.count; i += 1) {
        const j = 0.78 + rng() * 0.42;
        posAttr.setXYZ(i, posAttr.getX(i) * j, posAttr.getY(i) * j, posAttr.getZ(i) * j);
      }
      nucGeo.computeVertexNormals();
      bodyMat = new THREE.MeshStandardMaterial({
        color: '#b8e8ff',
        roughness: 0.65,
        metalness: 0.1,
        emissive: '#44b8dc',
        emissiveIntensity: 0.35,
      });
      mesh = new THREE.Mesh(nucGeo, bodyMat);
      mesh.userData = { bodyId: 'comet', name: def.name };
      root.add(mesh);

      // Larger invisible hit helper for effortless clicking
      const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 12, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.userData = { bodyId: 'comet', name: def.name };
      root.add(hitMesh);
      interactables.push(hitMesh);

      // Glowing coma halo
      const coma = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: makeRadialGlowTexture('rgba(230,255,255,0.95)', 'rgba(84,218,255,0.45)'),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.9,
        })
      );
      coma.scale.setScalar(2.4);
      root.add(coma);

      // Dual tail oriented along +Y inside tailGroup (rotated away from Sun every frame!)
      tailGroup = new THREE.Group();

      const makeTailShader = (coreHex, edgeHex, opacity) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uCore: { value: new THREE.Color(coreHex) },
            uEdge: { value: new THREE.Color(edgeHex) },
            uOpacity: { value: opacity },
          },
          vertexShader: `
            varying float vAlong;
            varying vec3 vViewNormal;
            void main() {
              vAlong = uv.y;
              vViewNormal = normalize(normalMatrix * normal);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform vec3 uCore;
            uniform vec3 uEdge;
            uniform float uOpacity;
            varying float vAlong;
            varying vec3 vViewNormal;
            void main() {
              float lengthFade = pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.65) * smoothstep(0.0, 0.08, vAlong + 0.04);
              float edgeFade = pow(abs(dot(normalize(vViewNormal), vec3(0.0, 0.0, 1.0))), 1.75);
              vec3 col = mix(uCore, uEdge, vAlong);
              gl_FragColor = vec4(col, lengthFade * edgeFade * uOpacity);
            }
          `,
        });

      // Straight slender cyan ion tail
      const ionLen = 9.8;
      const ionGeo = new THREE.CylinderGeometry(0.95, 0.16, ionLen, 24, 1, true);
      ionGeo.translate(0, ionLen * 0.5, 0);
      const ionTail = new THREE.Mesh(ionGeo, makeTailShader('#c8fbff', '#289cff', 0.85));
      tailGroup.add(ionTail);

      // Wider slightly angled warm golden dust tail
      const dustLen = 7.4;
      const dustGeo = new THREE.CylinderGeometry(1.45, 0.24, dustLen, 24, 1, true);
      dustGeo.translate(0, dustLen * 0.5, 0);
      const dustTail = new THREE.Mesh(dustGeo, makeTailShader('#fff4d4', '#ffae52', 0.56));
      dustTail.rotation.z = 0.24;
      dustTail.rotation.x = 0.08;
      tailGroup.add(dustTail);

      root.add(tailGroup);
    } else if (def.id === 'voyager') {
      const probeGroup = new THREE.Group();

      // White parabolic high-gain dish (LatheGeometry silhouette)
      const dishPts = [];
      for (let i = 0; i <= 10; i += 1) {
        const r = (i / 10) * 0.42;
        const y = r * r * 0.72;
        dishPts.push(new THREE.Vector2(r, y));
      }
      const dish = new THREE.Mesh(
        new THREE.LatheGeometry(dishPts, 32),
        new THREE.MeshStandardMaterial({
          color: '#f2efe6',
          roughness: 0.42,
          metalness: 0.18,
          emissive: '#354058',
          emissiveIntensity: 0.28,
          side: THREE.DoubleSide,
        })
      );
      dish.position.y = 0.08;
      probeGroup.add(dish);

      // 3 crisp tripod struts anchoring the central feed horn above the dish
      const strutMat = new THREE.MeshStandardMaterial({ color: '#c4cad4', roughness: 0.45, metalness: 0.55 });
      for (let s = 0; s < 3; s += 1) {
        const ang = (s / 3) * Math.PI * 2;
        const pStart = new THREE.Vector3(Math.cos(ang) * 0.32, 0.15, Math.sin(ang) * 0.32);
        const pEnd = new THREE.Vector3(0, 0.34, 0);
        const dir = pEnd.clone().sub(pStart);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, dir.length(), 6), strutMat);
        strut.position.copy(pStart.clone().add(pEnd).multiplyScalar(0.5));
        strut.quaternion.setFromUnitVectors(_up, dir.normalize());
        probeGroup.add(strut);
      }

      // Feed horn housing + blinking amber beacon at tripod apex
      const horn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.032, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: '#cfd4dc', roughness: 0.35, metalness: 0.65 })
      );
      horn.position.set(0, 0.34, 0);
      probeGroup.add(horn);

      // Golden foil octagonal spacecraft bus (warm fill so facets shine in deep space)
      const bus = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.15, 8),
        new THREE.MeshStandardMaterial({
          color: '#f0c45c',
          roughness: 0.28,
          metalness: 0.85,
          emissive: '#5a3b0c',
          emissiveIntensity: 0.35,
        })
      );
      bus.position.y = -0.02;
      probeGroup.add(bus);

      // Long magnetometer boom
      const magBoom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 1.25, 6),
        strutMat
      );
      magBoom.rotation.z = Math.PI / 2;
      magBoom.position.set(0.68, -0.02, 0);
      probeGroup.add(magBoom);

      // RTG power boom angled opposite
      const rtgBoom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.034, 0.62, 8),
        new THREE.MeshStandardMaterial({ color: '#4c525e', roughness: 0.5, metalness: 0.55, emissive: '#1d222a', emissiveIntensity: 0.3 })
      );
      rtgBoom.rotation.z = -1.15;
      rtgBoom.position.set(-0.36, -0.14, 0.12);
      probeGroup.add(rtgBoom);

      // Blinking amber beacon
      beaconMat = new THREE.MeshBasicMaterial({ color: '#ffae38', transparent: true, opacity: 0.9 });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), beaconMat);
      beacon.position.set(0, 0.385, 0);
      probeGroup.add(beacon);

      const hitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 12, 12),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitSphere.userData = { bodyId: 'voyager', name: def.name };
      probeGroup.add(hitSphere);
      interactables.push(hitSphere);

      probeGroup.rotation.set(0.28, -0.55, -0.18);
      root.add(probeGroup);
      mesh = probeGroup;
    }

    const selectHalo = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(0.75, def.size * 2.1), 0.006, 8, 64),
      new THREE.MeshBasicMaterial({
        color: '#ffe49e',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    selectHalo.rotation.x = Math.PI / 2;
    root.add(selectHalo);

    group.add(root);
    entries[def.id] = { def, root, mesh, bodyMat, charon, tailGroup, beaconMat, guideLine, guideMat, selectHalo };
  });

  return { group, entries };
}

/**
 * 1,100 tumbling irregular rocky asteroids orbiting between Mars and Jupiter.
 */
function buildAsteroidBelt() {
  const rng = createSeededRng(20260401);
  const geo = new THREE.DodecahedronGeometry(0.11, 0);
  const posAttr = geo.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    const jitter = 0.78 + rng() * 0.44;
    posAttr.setXYZ(i, posAttr.getX(i) * jitter, posAttr.getY(i) * jitter, posAttr.getZ(i) * jitter);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#b8aa98',
    roughness: 0.92,
    metalness: 0.12,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, ASTEROID_BELT.count);
  mesh.frustumCulled = false;

  const data = [];
  for (let i = 0; i < ASTEROID_BELT.count; i += 1) {
    const r = ASTEROID_BELT.innerRadius + rng() * (ASTEROID_BELT.outerRadius - ASTEROID_BELT.innerRadius);
    const angle = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * ASTEROID_BELT.verticalSpread;
    const speed = 0.14 + (1 - (r - ASTEROID_BELT.innerRadius) / 2.6) * 0.08 + rng() * 0.04;
    const sx = 0.45 + rng() * 1.45;
    data.push({
      r, angle, y, speed,
      sx, sy: sx * (0.6 + rng() * 0.65), sz: sx * (0.6 + rng() * 0.65),
      rx: rng() * Math.PI, ry: rng() * Math.PI,
      spinX: (rng() - 0.5) * 0.9, spinY: (rng() - 0.5) * 1.1,
    });
    const tone = rng();
    if (tone < 0.4) _color.set('#8f8478');
    else if (tone < 0.78) _color.set('#b8a48c');
    else _color.set('#737a86');
    mesh.setColorAt(i, _color);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return { mesh, data };
}

/**
 * 900 icy frost-blue and pale slate shards forming the outer Kuiper Belt past Neptune.
 */
function buildKuiperBelt() {
  const rng = createSeededRng(994411);
  const geo = new THREE.DodecahedronGeometry(0.095, 0);
  const posAttr = geo.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    const j = 0.78 + rng() * 0.42;
    posAttr.setXYZ(i, posAttr.getX(i) * j, posAttr.getY(i) * j, posAttr.getZ(i) * j);
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#c2e4ff',
    roughness: 0.62,
    metalness: 0.14,
    emissive: '#1e3c5c',
    emissiveIntensity: 0.18,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, KUIPER_BELT.count);
  mesh.frustumCulled = false;

  const data = [];
  for (let i = 0; i < KUIPER_BELT.count; i += 1) {
    const r = KUIPER_BELT.innerRadius + rng() * (KUIPER_BELT.outerRadius - KUIPER_BELT.innerRadius);
    const angle = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * KUIPER_BELT.verticalSpread;
    const speed = 0.045 + rng() * 0.03;
    const sx = 0.45 + rng() * 1.4;
    data.push({
      r, angle, y, speed,
      sx, sy: sx * (0.65 + rng() * 0.6), sz: sx * (0.65 + rng() * 0.6),
      rx: rng() * Math.PI, ry: rng() * Math.PI,
      spinX: (rng() - 0.5) * 0.45, spinY: (rng() - 0.5) * 0.5,
    });
    const tone = rng();
    if (tone < 0.4) _color.set('#96c2e8');
    else if (tone < 0.76) _color.set('#c4e0f8');
    else _color.set('#7a8ca8');
    mesh.setColorAt(i, _color);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return { mesh, data };
}

/**
 * 28 tapered glowing shooting stars / meteor streaks soaring across deep space.
 */
function createMeteorShower() {
  const group = new THREE.Group();
  const meteors = [];
  const rng = createSeededRng(88219);
  const streakTex = createMeteorStreakTexture();
  for (let i = 0; i < 28; i += 1) {
    const length = 7.5 + rng() * 11.0;
    const thickness = 0.28 + rng() * 0.22;
    const geo = new THREE.PlaneGeometry(length, thickness);
    const mat = new THREE.MeshBasicMaterial({
      map: streakTex,
      color: i % 3 === 0 ? '#d8f4ff' : i % 3 === 1 ? '#ffe8b4' : '#f4d2ff',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.z = -0.26 + (rng() - 0.5) * 0.06;
    group.add(mesh);
    meteors.push({
      mesh, mat,
      startX: -105 - rng() * 40,
      y: -36 + rng() * 88,
      z: -105 - rng() * 55,
      cycle: 4.8 + rng() * 8.0,
      delay: rng() * 8.5,
      burstAge: 99,
      speedScale: 0.85 + rng() * 0.45,
    });
  }
  return { group, meteors };
}

/**
 * Razor-thin expanding shockwave pulse rings fired on view changes and clicks.
 */
function createPulseWaves() {
  const waves = [];
  for (let i = 0; i < 2; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, i === 0 ? 0.018 : 0.011, 8, 108),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? '#ffd984' : '#7ec8ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    mesh.rotation.x = Math.PI / 2;
    waves.push({ mesh, age: 99, duration: i === 0 ? 1.55 : 1.9 });
  }
  return waves;
}

/**
 * Procedural Web Audio synthesizer with unique morphing ambient drones per planet
 * and filtered bandpass warp-whoosh transitions.
 */
function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let droneA = null;
  let droneB = null;
  let filter = null;
  let noiseBuf = null;
  let enabled = false;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 1.6;
    filter.connect(masterGain);

    droneA = ctx.createOscillator();
    droneB = ctx.createOscillator();
    const gA = ctx.createGain();
    const gB = ctx.createGain();
    droneA.type = 'sine';
    droneB.type = 'triangle';
    droneA.frequency.value = 110;
    droneB.frequency.value = 164.81;
    gA.gain.value = 0.08;
    gB.gain.value = 0.045;
    droneA.connect(gA);
    droneB.connect(gB);
    gA.connect(filter);
    gB.connect(filter);
    droneA.start();
    droneB.start();

    // Short white-noise buffer for warp whoosh sweeps
    const len = Math.floor(ctx.sampleRate * 1.1);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  return {
    toggle() {
      const ac = ensureContext();
      if (!ac) return false;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      enabled = !enabled;
      masterGain.gain.setTargetAtTime(enabled ? 0.28 : 0, ac.currentTime, 0.28);
      return enabled;
    },
    setBodyProfile(bodyId) {
      if (!ctx || !droneA || !droneB || !filter) return;
      const p = BODY_SOUND_PROFILES[bodyId] || BODY_SOUND_PROFILES.sun;
      const now = ctx.currentTime;
      if (droneA.type !== p.wave) droneA.type = p.wave;
      droneA.frequency.setTargetAtTime(p.base, now, 0.45);
      droneB.frequency.setTargetAtTime(p.shimmer, now, 0.55);
      filter.frequency.setTargetAtTime(p.cutoff, now, 0.5);
    },
    playWarpWhoosh() {
      if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(220, now);
      bp.frequency.exponentialRampToValueAtTime(1150, now + 0.36);
      bp.frequency.exponentialRampToValueAtTime(240, now + 0.85);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
      src.connect(bp);
      bp.connect(g);
      g.connect(masterGain);
      src.start(now);
      src.stop(now + 0.92);
    },
    chime(freq = 523.25) {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.42);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.1, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.9);
    },
  };
}

function wrapFactLines(text, maxChars = 35) {
  const words = text.split(' ');
  const lines = ['', ''];
  let idx = 0;
  for (const w of words) {
    if (idx === 0 && (lines[0] + ' ' + w).trim().length <= maxChars) {
      lines[0] = (lines[0] + ' ' + w).trim();
    } else {
      idx = 1;
      lines[1] = (lines[1] + ' ' + w).trim();
    }
  }
  return lines;
}

/**
 * Pure SVG DOM button painter (ZERO CSS).
 */
function paintSvgButton(anchorEl, fill, stroke, textColor, labelText = null) {
  if (!anchorEl) return;
  const shape = anchorEl.querySelector('rect, circle');
  const txt = anchorEl.querySelector('text');
  if (shape) {
    shape.setAttribute('fill', fill);
    shape.setAttribute('stroke', stroke);
  }
  if (txt) {
    txt.setAttribute('fill', textColor);
    if (labelText !== null) txt.textContent = labelText;
  }
}

function attachHoverGlow(anchorEl, isActiveFn, idleStyle, hoverStyle) {
  if (!anchorEl) return;
  anchorEl.addEventListener('pointerenter', () => {
    if (!isActiveFn()) paintSvgButton(anchorEl, hoverStyle.fill, hoverStyle.stroke, hoverStyle.text);
  });
  anchorEl.addEventListener('pointerleave', () => {
    if (!isActiveFn()) paintSvgButton(anchorEl, idleStyle.fill, idleStyle.stroke, idleStyle.text);
  });
}

/**
 * Builds the compact colored-dot SVG quick-jump selector bar for all 13 worlds (ZERO CSS).
 */
function buildQuickJumpBar(containerEl, onSelect) {
  if (!containerEl) return {};
  const buttons = {};
  containerEl.textContent = '';

  TOUR_ORDER.forEach((id, idx) => {
    const body = getBodyById(id);
    if (!body) return;
    const anchor = document.createElement('a');
    anchor.setAttribute('href', `#${id}`);
    anchor.setAttribute('role', 'button');
    anchor.setAttribute('id', `btn-quick-${id}`);
    anchor.setAttribute('aria-label', `Focus ${body.name}`);
    anchor.setAttribute('aria-pressed', 'false');

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '48');
    svg.setAttribute('height', '22');
    svg.setAttribute('viewBox', '0 0 48 22');
    svg.setAttribute('aria-hidden', 'true');

    const rect = document.createElementNS(SVG_NS, 'rect');
    rect.setAttribute('x', '0.8');
    rect.setAttribute('y', '0.8');
    rect.setAttribute('width', '46.4');
    rect.setAttribute('height', '20.4');
    rect.setAttribute('rx', '10.2');
    rect.setAttribute('fill', '#0d1328');
    rect.setAttribute('stroke', '#25355c');
    rect.setAttribute('stroke-width', '1');

    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', '10');
    dot.setAttribute('cy', '11');
    dot.setAttribute('r', '3.6');
    dot.setAttribute('fill', body.accent || body.color);

    const txt = document.createElementNS(SVG_NS, 'text');
    txt.setAttribute('x', '28');
    txt.setAttribute('y', '14.5');
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-family', 'Verdana, Arial, sans-serif');
    txt.setAttribute('font-size', '9.5');
    txt.setAttribute('font-weight', '600');
    txt.setAttribute('fill', '#c0d2f0');
    txt.textContent = body.short || body.name.slice(0, 3);

    svg.appendChild(rect);
    svg.appendChild(dot);
    svg.appendChild(txt);
    anchor.appendChild(svg);

    anchor.addEventListener('click', (e) => {
      e.preventDefault();
      onSelect(id);
    });
    containerEl.appendChild(anchor);
    if (idx < TOUR_ORDER.length - 1) containerEl.appendChild(document.createTextNode(' '));
    buttons[id] = anchor;
  });

  return buttons;
}

/**
 * Main application bootstrap.
 */
function initApp() {
  const canvas = document.getElementById('scene-canvas');
  if (!canvas) return;

  const topBar = document.getElementById('top-bar');
  const quickBar = document.getElementById('quick-bar');
  const photoBar = document.getElementById('photo-bar');
  const bottomBar = document.getElementById('bottom-bar');
  const quickJumpNav = document.getElementById('quick-jump-nav');
  const factsCell = document.getElementById('facts-cell');
  const factsRowMobile = document.getElementById('facts-row-mobile');
  const factsCardRow = document.getElementById('facts-card-row');
  const compareCardRow = document.getElementById('compare-card-row');
  const factsActionsRow1 = document.getElementById('facts-actions-row-1');
  const factsActionsRow2 = document.getElementById('facts-actions-row-2');
  const radarRow = document.getElementById('radar-row');
  const radarRingsEl = document.getElementById('radar-rings');
  const radarBlipsEl = document.getElementById('radar-blips');
  const radarReadoutEl = document.getElementById('radar-readout');
  const readoutEl = document.getElementById('selected-readout');
  const speedReadoutEl = document.getElementById('speed-readout');

  const btnPlay = document.getElementById('btn-play');
  const btnExplode = document.getElementById('btn-explode');
  const btnGuides = document.getElementById('btn-guides');
  const btnRadar = document.getElementById('btn-radar');
  const btnEventAlign = document.getElementById('btn-event-align');
  const btnEventEclipse = document.getElementById('btn-event-eclipse');
  const btnEventHalley = document.getElementById('btn-event-halley');
  const btnMeteors = document.getElementById('btn-meteors');
  const btnReset = document.getElementById('btn-reset');
  const btnSound = document.getElementById('btn-sound');
  const btnVoice = document.getElementById('btn-voice');
  const btnSpeedDown = document.getElementById('btn-speed-down');
  const btnSpeedUp = document.getElementById('btn-speed-up');
  const btnTour = document.getElementById('btn-tour');
  const btnChaseComet = document.getElementById('btn-chase-comet');
  const btnPhoto = document.getElementById('btn-photo');
  const btnPhotoSave = document.getElementById('btn-photo-save');
  const btnPhotoExit = document.getElementById('btn-photo-exit');

  const timeScrubSvg = document.getElementById('time-scrub-svg');
  const yearReadoutEl = document.getElementById('year-readout');
  const timeScrubFill = document.getElementById('time-scrub-fill');
  const timeScrubThumb = document.getElementById('time-scrub-thumb');

  const btnFactPrev = document.getElementById('btn-fact-prev');
  const btnFactNext = document.getElementById('btn-fact-next');
  const btnFactCompare = document.getElementById('btn-fact-compare');
  const btnCmpPrev = document.getElementById('btn-cmp-prev');
  const btnCmpNext = document.getElementById('btn-cmp-next');
  const btnFactClose = document.getElementById('btn-fact-close');
  const btnMPrev = document.getElementById('btn-m-prev');
  const btnMNext = document.getElementById('btn-m-next');
  const btnMClose = document.getElementById('btn-m-close');

  const factEls = {
    gradLight: document.getElementById('fact-grad-light'),
    gradMid: document.getElementById('fact-grad-mid'),
    gradDark: document.getElementById('fact-grad-dark'),
    ring: document.getElementById('fact-ring'),
    title: document.getElementById('fact-title'),
    cls: document.getElementById('fact-class'),
    summary: document.getElementById('fact-summary'),
    distance: document.getElementById('fact-distance'),
    diameter: document.getElementById('fact-diameter'),
    period: document.getElementById('fact-period'),
    temp: document.getElementById('fact-temp'),
    moons: document.getElementById('fact-moons'),
    note1: document.getElementById('fact-note-1'),
    note2: document.getElementById('fact-note-2'),
    status: document.getElementById('fact-status'),
    mTitle: document.getElementById('mobile-fact-title'),
    mStats: document.getElementById('mobile-fact-stats'),
    mNote: document.getElementById('mobile-fact-note'),
  };

  const cmpEls = {
    aLight: document.getElementById('cmp-a-light'),
    aMid: document.getElementById('cmp-a-mid'),
    bLight: document.getElementById('cmp-b-light'),
    bMid: document.getElementById('cmp-b-mid'),
    circleA: document.getElementById('cmp-circle-a'),
    ringA: document.getElementById('cmp-ring-a'),
    circleB: document.getElementById('cmp-circle-b'),
    ringB: document.getElementById('cmp-ring-b'),
    nameA: document.getElementById('cmp-name-a'),
    nameB: document.getElementById('cmp-name-b'),
    ratio: document.getElementById('cmp-ratio'),
    diamA: document.getElementById('cmp-diam-a'),
    diamB: document.getElementById('cmp-diam-b'),
    distA: document.getElementById('cmp-dist-a'),
    distB: document.getElementById('cmp-dist-b'),
    perA: document.getElementById('cmp-per-a'),
    perB: document.getElementById('cmp-per-b'),
    tempA: document.getElementById('cmp-temp-a'),
    tempB: document.getElementById('cmp-temp-b'),
    lightTime: document.getElementById('cmp-light-time'),
    lightAu: document.getElementById('cmp-light-au'),
  };

  const viewButtons = {
    overview: document.getElementById('btn-view-overview'),
    inner: document.getElementById('btn-view-inner'),
    outer: document.getElementById('btn-view-outer'),
  };
  const moodButtons = {
    twilight: document.getElementById('btn-mood-twilight'),
    dawn: document.getElementById('btn-mood-dawn'),
    golden: document.getElementById('btn-mood-golden'),
    midnight: document.getElementById('btn-mood-midnight'),
  };

  // Detect WebGL software renderer (SwiftShader) so we pace frames cleanly
  const probeCanvas = document.createElement('canvas');
  const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  let isSoftwareGl = false;
  if (probeGl) {
    const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const rendererStr = String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);
    }
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
  } catch {
    if (readoutEl) readoutEl.textContent = 'WebGL unavailable in this browser';
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  const initialMood = LIGHTING_MOODS.twilight;
  scene.background = new THREE.Color(initialMood.skyTop);

  const baseFov = 46;
  const camera = new THREE.PerspectiveCamera(baseFov, 16 / 9, 0.25, 520);
  camera.position.set(...CAMERA_PRESETS.overview.position);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.0;
  controls.maxDistance = 155;
  controls.target.set(...CAMERA_PRESETS.overview.target);
  controls.update();

  // Dramatic sunlight with crisp night sides so Earth's cities & Saturn ring shadows pop
  const sunLight = new THREE.PointLight('#ffe2a8', 9.5, 220, 0.22);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#88a8ff', '#1b1438', 0.28);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#9ad0ff', 0.32);
  rimLight.position.set(-28, 22, -32);
  scene.add(rimLight);

  // Build deep-space scene components
  const skyDome = createGalaxySkyDome(initialMood);
  scene.add(skyDome.mesh);

  const starfield = createStarfieldAndDust();
  scene.add(starfield);

  const animatedStardust = createAnimatedStardust();
  scene.add(animatedStardust);

  const constellations = createConstellations();
  scene.add(constellations.group);

  const interactables = [];
  const sunObj = buildSun(interactables);
  scene.add(sunObj.sunGroup);

  const solarSystem = buildSolarSystemPlanets(interactables);
  scene.add(solarSystem.group);

  const extraBodies = buildExtraBodies(interactables);
  scene.add(extraBodies.group);

  const asteroidBelt = buildAsteroidBelt();
  scene.add(asteroidBelt.mesh);

  const kuiperBelt = buildKuiperBelt();
  scene.add(kuiperBelt.mesh);

  const meteorShower = createMeteorShower();
  scene.add(meteorShower.group);

  const pulseWaves = createPulseWaves();
  pulseWaves.forEach((w) => scene.add(w.mesh));

  const audio = createAudioEngine();

  const state = {
    playing: true,
    exploded: false,
    explodeFactor: 0,
    speed: 1.0,
    moodKey: 'twilight',
    activeView: 'overview',
    tourActive: false,
    tourTimer: 0,
    chaseComet: false,
    guidesVisible: true,
    radarVisible: true,
    photoMode: false,
    voiceOn: false,
    selectedId: null,
    activeCard: null,
    compareMode: false,
    compareTargetId: 'jupiter',
    soundOn: false,
    isDragging: false,
    isScrubbing: false,
    simTime: 0,
    lastTrackedPos: new THREE.Vector3(),
    hasTrackedPos: false,
    camAnim: null,
    showerBurstTimer: 0,
    solarSurge: 0,
    constellationPulse: 0,
    asteroidGlow: 0,
    warpFactor: 0,
    starYawOffset: 0,
    orbitWave: { active: false, mode: 'all', age: 99, duration: 2.2 },
  };

  function stopSpeech() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore unavailable speech synth engines
      }
    }
  }

  function speakBody(body) {
    if (!state.voiceOn || !body) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const text = buildNarrationScript(body);
      if (!text) return;
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.98;
      utt.pitch = 1.0;
      window.speechSynthesis.speak(utt);
    } catch {
      // Ignore synthesis errors gracefully
    }
  }

  function syncTimeScrubber() {
    const year = computeEpochYear(state.simTime);
    const minY = TIME_TRAVEL.baseYear + TIME_TRAVEL.minOffsetYears;
    const maxY = TIME_TRAVEL.baseYear + TIME_TRAVEL.maxOffsetYears;
    const clampedY = Math.max(minY, Math.min(maxY, year));
    const norm = (clampedY - minY) / (maxY - minY);
    const x = 48 + norm * (130 - 48);
    if (yearReadoutEl) yearReadoutEl.textContent = String(clampedY);
    if (timeScrubFill) timeScrubFill.setAttribute('x2', x.toFixed(1));
    if (timeScrubThumb) timeScrubThumb.setAttribute('cx', x.toFixed(1));
    if (timeScrubSvg) timeScrubSvg.setAttribute('aria-valuenow', String(clampedY));
  }

  function applyGuidesVisibility() {
    const v = state.guidesVisible;
    solarSystem.orbitGuides.forEach((g) => {
      g.line.visible = v;
    });
    solarSystem.planets.forEach((p) => {
      p.trailLine.visible = v;
    });
    Object.values(extraBodies.entries).forEach((entry) => {
      entry.guideLine.visible = v;
    });
    asteroidBelt.mesh.visible = v;
    kuiperBelt.mesh.visible = v;
    document.body.setAttribute('data-guides', String(v));
  }

  function downloadPhotoPng() {
    renderer.render(scene, camera);
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    const slug = (state.selectedId || state.activeView || 'solar-system').toLowerCase();
    a.download = `solstice-observatory-${slug}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (btnPhotoSave) {
      paintSvgButton(btnPhotoSave, '#153b42', '#70ffd6', '#e6fff8', 'Saved PNG!');
      setTimeout(() => {
        paintSvgButton(btnPhotoSave, '#132544', '#6fe0ff', '#dff8ff', 'Download PNG');
      }, 1500);
    }
  }

  function triggerOrbitWave(mode = 'all') {
    state.orbitWave.active = true;
    state.orbitWave.mode = mode;
    state.orbitWave.age = 0;
    state.orbitWave.duration = mode === 'all' ? 2.2 : 1.55;
  }

  function getBodyWorldPosition(id, out) {
    if (id === 'sun') return out.set(0, 0, 0);
    const pFound = solarSystem.planets.find((p) => p.def.id === id);
    if (pFound) return out.copy(pFound.root.position);
    const eFound = extraBodies.entries[id];
    if (eFound) return out.copy(eFound.root.position);
    return out.set(0, 0, 0);
  }

  function triggerPulse(centerPos, colorA = '#ffd984', colorB = '#7ec8ff') {
    pulseWaves[0].age = 0;
    pulseWaves[0].mesh.position.copy(centerPos);
    pulseWaves[0].mesh.material.color.set(colorA);
    pulseWaves[1].age = -0.14;
    pulseWaves[1].mesh.position.copy(centerPos);
    pulseWaves[1].mesh.material.color.set(colorB);
  }

  function triggerMeteorBurst() {
    state.showerBurstTimer = 3.2;
    meteorShower.meteors.forEach((m, i) => {
      m.burstAge = -i * 0.12;
    });
  }

  function syncViewportSize() {
    const headerEl = topBar ? topBar.parentElement || topBar : null;
    const footerEl = bottomBar ? bottomBar.parentElement || bottomBar : null;
    const isNarrow = window.innerWidth < 720;

    if (topBar) topBar.hidden = state.photoMode;
    if (quickBar) quickBar.hidden = state.photoMode;
    if (photoBar) photoBar.hidden = !state.photoMode;
    if (footerEl) footerEl.hidden = state.photoMode;

    const showCard = Boolean(state.activeCard || state.compareMode);
    const showRadar = !state.photoMode && !isNarrow && state.radarVisible;

    if (state.photoMode) {
      if (factsCell) factsCell.hidden = true;
      if (factsRowMobile) factsRowMobile.hidden = true;
    } else if (showCard) {
      if (isNarrow) {
        if (factsCell) factsCell.hidden = true;
        if (factsRowMobile) factsRowMobile.hidden = false;
      } else {
        if (factsCell) {
          factsCell.hidden = false;
          factsCell.setAttribute('width', '280');
        }
        if (factsRowMobile) factsRowMobile.hidden = true;
      }
    } else if (showRadar) {
      if (factsCell) {
        factsCell.hidden = false;
        factsCell.setAttribute('width', '128');
      }
      if (factsRowMobile) factsRowMobile.hidden = true;
    } else {
      if (factsCell) factsCell.hidden = true;
      if (factsRowMobile) factsRowMobile.hidden = true;
    }

    if (factsCardRow) factsCardRow.hidden = !showCard || state.compareMode;
    if (compareCardRow) compareCardRow.hidden = !showCard || !state.compareMode;
    if (factsActionsRow1) factsActionsRow1.hidden = !showCard;
    if (factsActionsRow2) factsActionsRow2.hidden = !showCard;
    if (radarRow) radarRow.hidden = !showRadar;
    if (btnCmpPrev) btnCmpPrev.hidden = !state.compareMode;
    if (btnCmpNext) btnCmpNext.hidden = !state.compareMode;
    document.body.setAttribute('data-compare', String(state.compareMode));
    document.body.setAttribute('data-photo', String(state.photoMode));
    document.body.setAttribute('data-radar', String(state.radarVisible));

    const sideW = factsCell && !factsCell.hidden ? (showCard ? 276 : 128) : 0;
    const mobileStripH = factsRowMobile && !factsRowMobile.hidden ? Math.ceil(factsRowMobile.getBoundingClientRect().height) : 0;
    const headerH = headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 40;
    const footerH = state.photoMode ? 0 : (footerEl ? Math.ceil(footerEl.getBoundingClientRect().height) : 49) + mobileStripH;
    const { width, height } = computeCanvasSize(window.innerWidth, window.innerHeight, headerH, footerH, sideW);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    canvas.width = Math.floor(width * renderer.getPixelRatio());
    canvas.height = Math.floor(height * renderer.getPixelRatio());
  }

  // Initialize interactive inline SVG Orbit Radar rings & clickable world blips
  const radarBlips = {};
  if (radarRingsEl && radarBlipsEl) {
    [5.5, 10.2, 19.6, 25.0, 34.4, 41.5].forEach((rVal, i) => {
      const rp = computeRadarPoint([rVal, 0, 0], 43, 56, 46);
      const ring = document.createElementNS(SVG_NS, 'circle');
      ring.setAttribute('cx', '56');
      ring.setAttribute('cy', '70');
      ring.setAttribute('r', (rp.x - 56).toFixed(1));
      ring.setAttribute('fill', 'none');
      ring.setAttribute('stroke', i === 5 ? '#35507d' : '#1b2b4d');
      ring.setAttribute('stroke-width', i === 5 ? '0.9' : '0.7');
      if (i === 5) ring.setAttribute('stroke-dasharray', '2 2');
      radarRingsEl.appendChild(ring);
    });
    const radarOrder = [...PLANET_DEFS, ...EXTRA_BODIES];
    radarOrder.forEach((b) => {
      const c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', '56');
      c.setAttribute('cy', '70');
      const rPx = b.id === 'jupiter' || b.id === 'saturn' ? 3.2 : b.id === 'earth' || b.id === 'uranus' || b.id === 'neptune' ? 2.6 : 2.1;
      c.setAttribute('r', String(rPx));
      c.setAttribute('fill', b.accent || b.color);
      c.setAttribute('stroke', '#080d20');
      c.setAttribute('stroke-width', '0.6');
      c.setAttribute('role', 'button');
      c.setAttribute('aria-label', `Jump to ${b.name}`);
      c.addEventListener('click', (e) => {
        e.preventDefault();
        state.tourActive = false;
        focusBody(b.id);
      });
      radarBlipsEl.appendChild(c);
      radarBlips[b.id] = c;
    });
  }

  function syncRadarAndLightSpeed() {
    if (radarBlipsEl && radarRow && !radarRow.hidden) {
      Object.entries(radarBlips).forEach(([id, el]) => {
        getBodyWorldPosition(id, _vec3b);
        const pt = computeRadarPoint([_vec3b.x, _vec3b.y, _vec3b.z], 43, 56, 46);
        el.setAttribute('cx', pt.x.toFixed(1));
        el.setAttribute('cy', (pt.y + 14).toFixed(1));
        const active = state.selectedId === id;
        el.setAttribute('stroke', active ? '#ffffff' : '#080d20');
        el.setAttribute('stroke-width', active ? '1.2' : '0.6');
      });
      if (radarReadoutEl) {
        radarReadoutEl.textContent = `LIVE · ${computeEpochYear(state.simTime)}`;
      }
    }
    if (state.compareMode) {
      const idA = state.selectedId || 'earth';
      const idB = state.compareTargetId || 'jupiter';
      getBodyWorldPosition(idA, _vec3b);
      const posA = [_vec3b.x, _vec3b.y, _vec3b.z];
      getBodyWorldPosition(idB, _vec3c);
      const posB = [_vec3c.x, _vec3c.y, _vec3c.z];
      const lt = computeLightTravelInfo(idA, idB, posA, posB);
      if (cmpEls.lightTime) cmpEls.lightTime.textContent = `${lt.formatted} at c`;
      if (cmpEls.lightAu) cmpEls.lightAu.textContent = `${lt.auLabel} live`;
    }
  }

  function toggleRadar() {
    state.radarVisible = !state.radarVisible;
    updateNavStyles();
    syncViewportSize();
    syncRadarAndLightSpeed();
    audio.chime(state.radarVisible ? 659.25 : 440.0);
  }

  function triggerAlignmentEvent(eventId) {
    state.tourActive = false;
    state.chaseComet = false;
    state.exploded = false;
    state.explodeFactor = 0;
    const solvedT = findAlignmentSimTime(eventId);
    state.simTime = solvedT;
    state.playing = false;
    document.body.setAttribute('data-playing', 'false');
    btnPlay?.setAttribute('aria-pressed', 'false');
    btnPlay?.setAttribute('aria-label', 'Play');
    paintSvgButton(btnPlay, IDLE_BTN.fill, IDLE_BTN.stroke, IDLE_BTN.text, 'Play');
    syncTimeScrubber();
    updateScene(0.016);
    syncRadarAndLightSpeed();

    if (eventId === 'eclipse') {
      focusBody('earth');
      if (factEls.status) factEls.status.textContent = 'SOLAR ECLIPSE ALIGNMENT · MOON IN LINE';
      if (readoutEl) readoutEl.textContent = `Solar Eclipse (${computeEpochYear(solvedT)}) · Moon shadows Earth`;
    } else if (eventId === 'perihelion') {
      focusBody('comet');
      if (factEls.status) factEls.status.textContent = 'HALLEY PERIHELION · CLOSEST TO SUN';
      if (readoutEl) readoutEl.textContent = `Halley Perihelion (${computeEpochYear(solvedT)}) · Peak solar tail`;
    } else {
      flyToPreset('overview', true);
      if (factEls.status) factEls.status.textContent = 'GRAND ALIGNMENT · PLANETS CLUSTERED';
      if (readoutEl) readoutEl.textContent = `Grand Alignment (${computeEpochYear(solvedT)}) · Syzygy view`;
    }
    triggerMeteorBurst();
    state.solarSurge = 1.1;
  }

  syncViewportSize();
  window.addEventListener('resize', syncViewportSize);

  const IDLE_BTN = { fill: '#0d1328', stroke: '#2c3e6b', text: '#c8d6f0' };
  const HOVER_BTN = { fill: '#192448', stroke: '#6f8ad0', text: '#f4f8ff' };
  const ACTIVE_GOLD = { fill: '#1b2342', stroke: '#e8be72', text: '#fff0cc' };
  const IDLE_TOUR = { fill: '#131f3a', stroke: '#4582b8', text: '#b8e4ff' };
  const ACTIVE_TOUR = { fill: '#11304a', stroke: '#6fe0ff', text: '#e2f9ff' };
  const MOOD_ACCENTS = {
    twilight: { fill: '#231942', stroke: '#b388ff', text: '#f0e2ff' },
    dawn: { fill: '#2f1636', stroke: '#f08cc0', text: '#ffe6f4' },
    golden: { fill: '#0e2c36', stroke: '#5fe0d0', text: '#dcfff9' },
    midnight: { fill: '#101d3b', stroke: '#7aa8ff', text: '#e2ecff' },
  };

  let quickButtons = {};

  function updateNavStyles() {
    Object.entries(viewButtons).forEach(([key, el]) => {
      if (!el) return;
      const active = !state.tourActive && !state.selectedId && state.activeView === key;
      el.setAttribute('aria-pressed', String(active));
      paintSvgButton(el, active ? ACTIVE_GOLD.fill : IDLE_BTN.fill, active ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke, active ? ACTIVE_GOLD.text : IDLE_BTN.text);
    });
    if (btnTour) {
      btnTour.setAttribute('aria-pressed', String(state.tourActive));
      paintSvgButton(btnTour, state.tourActive ? ACTIVE_TOUR.fill : IDLE_TOUR.fill, state.tourActive ? ACTIVE_TOUR.stroke : IDLE_TOUR.stroke, state.tourActive ? ACTIVE_TOUR.text : IDLE_TOUR.text, state.tourActive ? '■ Stop' : '▶ Tour');
    }
    if (btnChaseComet) {
      btnChaseComet.setAttribute('aria-pressed', String(state.chaseComet));
      paintSvgButton(btnChaseComet, state.chaseComet ? ACTIVE_TOUR.fill : IDLE_BTN.fill, state.chaseComet ? ACTIVE_TOUR.stroke : IDLE_BTN.stroke, state.chaseComet ? ACTIVE_TOUR.text : IDLE_BTN.text, state.chaseComet ? 'Chasing' : 'Chase');
    }
    if (btnPhoto) {
      btnPhoto.setAttribute('aria-pressed', String(state.photoMode));
      paintSvgButton(btnPhoto, state.photoMode ? ACTIVE_GOLD.fill : IDLE_BTN.fill, state.photoMode ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke, state.photoMode ? ACTIVE_GOLD.text : IDLE_BTN.text);
    }
    if (btnGuides) {
      btnGuides.setAttribute('aria-pressed', String(state.guidesVisible));
      paintSvgButton(btnGuides, state.guidesVisible ? IDLE_TOUR.fill : IDLE_BTN.fill, state.guidesVisible ? IDLE_TOUR.stroke : IDLE_BTN.stroke, state.guidesVisible ? IDLE_TOUR.text : IDLE_BTN.text, state.guidesVisible ? 'Guides' : 'No Guides');
    }
    if (btnRadar) {
      btnRadar.setAttribute('aria-pressed', String(state.radarVisible));
      paintSvgButton(btnRadar, state.radarVisible ? IDLE_TOUR.fill : IDLE_BTN.fill, state.radarVisible ? IDLE_TOUR.stroke : IDLE_BTN.stroke, state.radarVisible ? IDLE_TOUR.text : IDLE_BTN.text, state.radarVisible ? 'Radar' : 'No Radar');
    }
    if (btnVoice) {
      btnVoice.setAttribute('aria-pressed', String(state.voiceOn));
      paintSvgButton(btnVoice, state.voiceOn ? ACTIVE_GOLD.fill : IDLE_BTN.fill, state.voiceOn ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke, state.voiceOn ? ACTIVE_GOLD.text : IDLE_BTN.text, state.voiceOn ? 'Voice On' : 'Voice Off');
    }
    if (btnFactCompare) {
      btnFactCompare.setAttribute('aria-pressed', String(state.compareMode));
      paintSvgButton(btnFactCompare, state.compareMode ? ACTIVE_TOUR.fill : IDLE_TOUR.fill, state.compareMode ? ACTIVE_TOUR.stroke : IDLE_TOUR.stroke, state.compareMode ? ACTIVE_TOUR.text : IDLE_TOUR.text, state.compareMode ? 'Facts' : 'Compare');
    }
    Object.entries(moodButtons).forEach(([key, el]) => {
      if (!el) return;
      const active = state.moodKey === key;
      el.setAttribute('aria-pressed', String(active));
      const st = active ? MOOD_ACCENTS[key] : IDLE_BTN;
      paintSvgButton(el, st.fill, st.stroke, st.text);
    });
    Object.entries(quickButtons).forEach(([id, el]) => {
      const active = state.selectedId === id;
      el.setAttribute('aria-pressed', String(active));
      const body = getBodyById(id);
      paintSvgButton(
        el,
        active ? '#1d274a' : '#0d1328',
        active ? (body?.accent || '#e8be72') : '#25355c',
        active ? '#ffffff' : '#b8cae8'
      );
    });
    document.body.setAttribute('data-tour', String(state.tourActive));
    document.body.setAttribute('data-chase', String(state.chaseComet));
    document.body.setAttribute('data-voice', String(state.voiceOn));
  }

  function updateFactsCard(card, statusLabel = null) {
    if (!card) return;
    if (factEls.gradLight) factEls.gradLight.setAttribute('stop-color', card.accent);
    if (factEls.gradMid) factEls.gradMid.setAttribute('stop-color', card.color);
    if (factEls.gradDark) factEls.gradDark.setAttribute('stop-color', '#141224');
    if (factEls.ring) {
      const hasRing = card.id === 'saturn' || card.id === 'uranus' || card.id === 'view-overview' || card.id === 'view-outer';
      factEls.ring.setAttribute('visibility', hasRing ? 'visible' : 'hidden');
    }
    if (factEls.title) factEls.title.textContent = card.name;
    if (factEls.cls) factEls.cls.textContent = card.classification;
    if (factEls.summary) factEls.summary.textContent = card.summary;
    if (factEls.distance) factEls.distance.textContent = card.facts.distance;
    if (factEls.diameter) factEls.diameter.textContent = card.facts.diameter;
    if (factEls.period) factEls.period.textContent = card.facts.period;
    if (factEls.temp) factEls.temp.textContent = card.facts.temperature;
    if (factEls.moons) factEls.moons.textContent = card.facts.moons;
    const lines = wrapFactLines(card.facts.note, 34);
    if (factEls.note1) factEls.note1.textContent = lines[0];
    if (factEls.note2) factEls.note2.textContent = lines[1];
    if (factEls.status) {
      factEls.status.textContent = statusLabel || (state.tourActive ? `AUTO TOUR · ${TOUR_DWELL_SECONDS.toFixed(1)}S PER WORLD` : 'TRACKING LIVE · DRAG TO ORBIT');
    }
    if (factEls.mTitle) factEls.mTitle.textContent = card.name;
    if (factEls.mStats) factEls.mStats.textContent = `${card.facts.distance} · ${card.facts.diameter}`;
    if (factEls.mNote) factEls.mNote.textContent = card.facts.note;
  }

  function updateCompareCard() {
    const idA = state.selectedId || 'earth';
    const bodyA = getBodyById(idA) || getBodyById('earth');
    let bodyB = getBodyById(state.compareTargetId) || getBodyById('jupiter');
    if (bodyB.id === bodyA.id) {
      state.compareTargetId = bodyA.id === 'jupiter' ? 'earth' : 'jupiter';
      bodyB = getBodyById(state.compareTargetId);
    }

    const metrics = computeCompareMetrics(bodyA, bodyB);
    if (cmpEls.aLight) cmpEls.aLight.setAttribute('stop-color', bodyA.accent);
    if (cmpEls.aMid) cmpEls.aMid.setAttribute('stop-color', bodyA.color);
    if (cmpEls.bLight) cmpEls.bLight.setAttribute('stop-color', bodyB.accent);
    if (cmpEls.bMid) cmpEls.bMid.setAttribute('stop-color', bodyB.color);

    if (cmpEls.circleA) cmpEls.circleA.setAttribute('r', metrics.radA.toFixed(1));
    if (cmpEls.circleB) cmpEls.circleB.setAttribute('r', metrics.radB.toFixed(1));
    if (cmpEls.ringA) {
      const show = bodyA.id === 'saturn' || bodyA.id === 'uranus';
      cmpEls.ringA.setAttribute('visibility', show ? 'visible' : 'hidden');
      cmpEls.ringA.setAttribute('rx', (metrics.radA * 1.65).toFixed(1));
      cmpEls.ringA.setAttribute('ry', (metrics.radA * 0.36).toFixed(1));
    }
    if (cmpEls.ringB) {
      const show = bodyB.id === 'saturn' || bodyB.id === 'uranus';
      cmpEls.ringB.setAttribute('visibility', show ? 'visible' : 'hidden');
      cmpEls.ringB.setAttribute('rx', (metrics.radB * 1.65).toFixed(1));
      cmpEls.ringB.setAttribute('ry', (metrics.radB * 0.36).toFixed(1));
    }

    if (cmpEls.nameA) cmpEls.nameA.textContent = bodyA.name;
    if (cmpEls.nameB) cmpEls.nameB.textContent = bodyB.name;
    if (cmpEls.ratio) cmpEls.ratio.textContent = `${metrics.largerName} is ${metrics.ratioText}`;
    if (cmpEls.diamA) cmpEls.diamA.textContent = bodyA.facts.diameter;
    if (cmpEls.diamB) cmpEls.diamB.textContent = bodyB.facts.diameter;
    if (cmpEls.distA) cmpEls.distA.textContent = bodyA.facts.distance.split(' (')[0];
    if (cmpEls.distB) cmpEls.distB.textContent = bodyB.facts.distance.split(' (')[0];
    if (cmpEls.perA) cmpEls.perA.textContent = bodyA.facts.period;
    if (cmpEls.perB) cmpEls.perB.textContent = bodyB.facts.period;
    if (cmpEls.tempA) cmpEls.tempA.textContent = bodyA.facts.temperature;
    if (cmpEls.tempB) cmpEls.tempB.textContent = bodyB.facts.temperature;

    getBodyWorldPosition(bodyA.id, _vec3b);
    const posA = [_vec3b.x, _vec3b.y, _vec3b.z];
    getBodyWorldPosition(bodyB.id, _vec3c);
    const posB = [_vec3c.x, _vec3c.y, _vec3c.z];
    const lt = computeLightTravelInfo(bodyA.id, bodyB.id, posA, posB);
    if (cmpEls.lightTime) cmpEls.lightTime.textContent = `${lt.formatted} at c`;
    if (cmpEls.lightAu) cmpEls.lightAu.textContent = `${lt.auLabel} live`;

    if (factEls.mTitle) factEls.mTitle.textContent = `${bodyA.name} vs ${bodyB.name}`;
    if (factEls.mStats) factEls.mStats.textContent = `${metrics.largerName} is ${metrics.ratioText}`;
    if (factEls.mNote) factEls.mNote.textContent = `${lt.formatted} at light speed · ${bodyA.facts.diameter} vs ${bodyB.facts.diameter}`;
  }

  function flyToPreset(key, showCard = true) {
    const preset = CAMERA_PRESETS[key];
    if (!preset) return;
    state.tourActive = false;
    state.selectedId = null;
    state.compareMode = false;
    state.hasTrackedPos = false;
    state.activeView = key;
    document.body.setAttribute('data-view', key);
    document.body.setAttribute('data-selected', 'None');

    const viewCard = VIEW_CARDS[key];
    if (showCard && viewCard) {
      state.activeCard = viewCard;
      const hint =
        key === 'overview'
          ? 'GRAND OVERVIEW · PLANETS, BELTS & COMET'
          : key === 'inner'
            ? 'INNER ZONE · 4 ROCKY WORLDS'
            : 'OUTER ZONE · GIANTS, PLUTO & KUIPER BELT';
      updateFactsCard(viewCard, hint);
      if (readoutEl) readoutEl.textContent = `${viewCard.name} · ${viewCard.summary}`;
    } else {
      state.activeCard = null;
      if (readoutEl) readoutEl.textContent = 'Space Pause · 1–8 Planets · T Tour · X Compare';
    }

    updateNavStyles();
    syncViewportSize();

    const p0 = camera.position.toArray();
    const p2 = preset.position;
    const ctrl = [(p0[0] + p2[0]) * 0.5, Math.max(p0[1], p2[1]) * 0.5 + preset.arcLift, (p0[2] + p2[2]) * 0.5];
    state.camAnim = {
      type: 'preset', p0, ctrl, p2,
      startTarget: controls.target.toArray(), endTarget: preset.target,
      duration: preset.duration, fovBoost: preset.fovBoost + 2.5, elapsed: 0,
    };

    if (key === 'overview') {
      triggerPulse(_vec3.set(0, 0, 0), '#ffd984', '#a884ff');
      triggerOrbitWave('all');
      state.solarSurge = 1.0;
      state.constellationPulse = 1.0;
      state.asteroidGlow = 0.7;
      state.warpFactor = 0.55;
      triggerMeteorBurst();
    } else if (key === 'inner') {
      triggerPulse(_vec3.set(0, 0, 0), '#ffb35c', '#ffe8a8');
      triggerOrbitWave('inner');
      state.solarSurge = 1.25;
      state.warpFactor = 0.4;
    } else {
      triggerPulse(_vec3.set(0, 0, 0), '#6fe0ff', '#a88eff');
      triggerOrbitWave('outer');
      state.asteroidGlow = 1.2;
      state.constellationPulse = 1.1;
      state.warpFactor = 0.65;
      triggerMeteorBurst();
    }
    audio.setBodyProfile('sun');
    audio.playWarpWhoosh();
    audio.chime(key === 'inner' ? 587.33 : key === 'outer' ? 493.88 : 523.25);
  }

  function focusBody(bodyId) {
    const body = getBodyById(bodyId);
    if (!body) return;
    state.selectedId = bodyId;
    state.activeCard = body;
    state.tourTimer = 0;
    document.body.setAttribute('data-selected', body.name);
    updateFactsCard(body);
    if (state.compareMode) updateCompareCard();
    if (readoutEl) readoutEl.textContent = `${body.name} · ${body.summary}`;
    updateNavStyles();
    syncViewportSize();

    const targetWorld = getBodyWorldPosition(bodyId, new THREE.Vector3());
    state.lastTrackedPos.copy(targetWorld);
    state.hasTrackedPos = true;

    const rawOffset = computeFocusOffset(body.size, bodyId);
    const portraitScale = camera.aspect < 0.85 ? 1.48 : 1.0;
    const offset = [rawOffset[0] * portraitScale, rawOffset[1] * portraitScale, rawOffset[2] * portraitScale];
    const p0 = camera.position.toArray();
    const endPos = [targetWorld.x + offset[0], targetWorld.y + offset[1], targetWorld.z + offset[2]];
    const ctrl = [
      (p0[0] + endPos[0]) * 0.5,
      Math.max(p0[1], endPos[1]) * 0.5 + (state.tourActive ? 7.2 : 4.5),
      (p0[2] + endPos[2]) * 0.5,
    ];
    state.camAnim = {
      type: 'focus', bodyId, offset, p0, ctrl,
      startTarget: controls.target.toArray(),
      duration: state.tourActive ? 1.35 : 1.15,
      fovBoost: state.tourActive ? 11.5 : 7.0,
      elapsed: 0,
    };

    triggerPulse(targetWorld, body.accent, '#7ec8ff');
    state.solarSurge = bodyId === 'sun' ? 1.35 : 0.45;
    state.warpFactor = state.tourActive ? 1.0 : 0.55;
    state.constellationPulse = Math.max(state.constellationPulse, 0.55);
    if (state.tourActive) triggerMeteorBurst();

    const profile = BODY_SOUND_PROFILES[bodyId] || BODY_SOUND_PROFILES.sun;
    audio.setBodyProfile(bodyId);
    audio.playWarpWhoosh();
    audio.chime(profile.chime);
    if (state.voiceOn) speakBody(body);
  }

  function clearFocus(keepCamera = false, showOverviewCard = false) {
    state.tourActive = false;
    state.chaseComet = false;
    state.selectedId = null;
    state.activeCard = null;
    state.compareMode = false;
    state.hasTrackedPos = false;
    stopSpeech();
    document.body.setAttribute('data-selected', 'None');
    if (readoutEl) readoutEl.textContent = 'Space Pause · G Guides · F Chase · P Photo';
    updateNavStyles();
    syncViewportSize();
    if (!keepCamera) flyToPreset('overview', showOverviewCard);
  }

  function toggleCompareMode() {
    if (!state.selectedId) {
      state.selectedId = 'earth';
      state.activeCard = getBodyById('earth');
      focusBody('earth');
    }
    state.compareMode = !state.compareMode;
    if (state.compareMode) {
      if (state.compareTargetId === state.selectedId) {
        state.compareTargetId = state.selectedId === 'jupiter' ? 'earth' : 'jupiter';
      }
      updateCompareCard();
    } else if (state.selectedId) {
      updateFactsCard(getBodyById(state.selectedId));
    }
    updateNavStyles();
    syncViewportSize();
    audio.chime(state.compareMode ? 659.25 : 493.88);
  }

  function swapCompareTarget(step) {
    let nextId = getAdjacentBodyId(state.compareTargetId, step);
    if (nextId === (state.selectedId || 'earth')) {
      nextId = getAdjacentBodyId(nextId, step);
    }
    state.compareTargetId = nextId;
    updateCompareCard();
    audio.chime(587.33);
  }

  function togglePlay() {
    state.playing = !state.playing;
    btnPlay?.setAttribute('aria-pressed', String(state.playing));
    btnPlay?.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
    document.body.setAttribute('data-playing', String(state.playing));
    paintSvgButton(
      btnPlay,
      state.playing ? ACTIVE_GOLD.fill : IDLE_BTN.fill,
      state.playing ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke,
      state.playing ? ACTIVE_GOLD.text : IDLE_BTN.text,
      state.playing ? 'Pause' : 'Play'
    );
    state.solarSurge = state.playing ? 0.85 : 0.3;
    triggerPulse(_vec3.set(0, 0, 0), state.playing ? '#ffd984' : '#7ea8ff', '#a8c6ff');
  }

  function toggleExplode() {
    state.exploded = !state.exploded;
    btnExplode?.setAttribute('aria-pressed', String(state.exploded));
    document.body.setAttribute('data-exploded', String(state.exploded));
    paintSvgButton(
      btnExplode,
      state.exploded ? ACTIVE_GOLD.fill : IDLE_BTN.fill,
      state.exploded ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke,
      state.exploded ? ACTIVE_GOLD.text : IDLE_BTN.text,
      state.exploded ? 'Compact' : 'Expand'
    );
    triggerPulse(_vec3.set(0, 0, 0), '#7ec8ff', '#ffe29a');
    triggerOrbitWave('all');
    state.asteroidGlow = 1.15;
    state.constellationPulse = 0.85;
    audio.chime(state.exploded ? 659.25 : 440);
  }

  function toggleTour() {
    if (state.tourActive) {
      state.tourActive = false;
      updateNavStyles();
      if (state.selectedId) updateFactsCard(getBodyById(state.selectedId));
    } else {
      state.tourActive = true;
      state.compareMode = false;
      triggerMeteorBurst();
      const startId = state.selectedId ? getAdjacentBodyId(state.selectedId, 1) : 'sun';
      focusBody(startId);
    }
  }

  function toggleSound() {
    const on = audio.toggle();
    state.soundOn = on;
    btnSound?.setAttribute('aria-pressed', String(on));
    btnSound?.setAttribute('aria-label', on ? 'Sound On' : 'Sound Off');
    paintSvgButton(
      btnSound,
      on ? ACTIVE_GOLD.fill : IDLE_BTN.fill,
      on ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke,
      on ? ACTIVE_GOLD.text : IDLE_BTN.text,
      on ? 'Sound On' : 'Sound Off'
    );
    if (on) {
      const id = state.selectedId || 'sun';
      audio.setBodyProfile(id);
      audio.chime((BODY_SOUND_PROFILES[id] || BODY_SOUND_PROFILES.sun).chime);
    }
  }

  function toggleGuides() {
    state.guidesVisible = !state.guidesVisible;
    applyGuidesVisibility();
    updateNavStyles();
    audio.chime(state.guidesVisible ? 587.33 : 440.0);
  }

  function toggleChaseComet() {
    state.chaseComet = !state.chaseComet;
    if (state.chaseComet) {
      state.tourActive = false;
      state.compareMode = false;
      state.camAnim = null;
      state.selectedId = 'comet';
      const comet = getBodyById('comet');
      state.activeCard = comet;
      document.body.setAttribute('data-selected', comet.name);
      updateFactsCard(comet, 'FREE-FLY CHASE · DRAG TO EXIT');
      if (readoutEl) readoutEl.textContent = 'Chasing Comet Halley · Dual ion & dust tails';
      audio.setBodyProfile('comet');
      audio.playWarpWhoosh();
      if (state.voiceOn) speakBody(comet);
    }
    updateNavStyles();
    syncViewportSize();
  }

  function togglePhotoMode(forceState = null) {
    state.photoMode = typeof forceState === 'boolean' ? forceState : !state.photoMode;
    updateNavStyles();
    syncViewportSize();
    audio.chime(state.photoMode ? 659.25 : 493.88);
  }

  function toggleVoice() {
    state.voiceOn = !state.voiceOn;
    updateNavStyles();
    if (state.voiceOn) {
      const active = getBodyById(state.selectedId || 'sun');
      speakBody(active);
    } else {
      stopSpeech();
    }
  }

  function resetAll() {
    state.speed = 1.0;
    state.exploded = false;
    state.playing = true;
    state.chaseComet = false;
    state.guidesVisible = true;
    state.photoMode = false;
    state.simTime = 0;
    applyGuidesVisibility();
    syncTimeScrubber();
    stopSpeech();
    document.body.setAttribute('data-playing', 'true');
    document.body.setAttribute('data-exploded', 'false');
    if (speedReadoutEl) speedReadoutEl.textContent = '1.0x';
    paintSvgButton(btnPlay, ACTIVE_GOLD.fill, ACTIVE_GOLD.stroke, ACTIVE_GOLD.text, 'Pause');
    btnPlay?.setAttribute('aria-pressed', 'true');
    paintSvgButton(btnExplode, IDLE_BTN.fill, IDLE_BTN.stroke, IDLE_BTN.text, 'Expand');
    btnExplode?.setAttribute('aria-pressed', 'false');
    clearFocus(false, false);
    triggerOrbitWave('all');
    state.solarSurge = 1.1;
    state.constellationPulse = 1.0;
    triggerMeteorBurst();
  }

  // Build quick-jump selector strip inside #quick-jump-nav
  quickButtons = buildQuickJumpBar(quickJumpNav, (id) => {
    state.tourActive = false;
    focusBody(id);
  });
  // Re-measure header height now that #quick-jump-nav has populated its SVG chips
  syncViewportSize();

  // Hover glows for SVG controls
  Object.entries(viewButtons).forEach(([key, el]) => {
    attachHoverGlow(el, () => !state.tourActive && !state.selectedId && state.activeView === key, IDLE_BTN, HOVER_BTN);
  });
  Object.entries(moodButtons).forEach(([key, el]) => {
    attachHoverGlow(el, () => state.moodKey === key, IDLE_BTN, HOVER_BTN);
  });
  attachHoverGlow(btnTour, () => state.tourActive, IDLE_TOUR, HOVER_BTN);
  attachHoverGlow(btnFactCompare, () => state.compareMode, IDLE_TOUR, HOVER_BTN);
  attachHoverGlow(btnReset, () => false, { fill: '#17142b', stroke: '#6c588e', text: '#e2d2ff' }, { fill: '#261f47', stroke: '#9f82d0', text: '#fff2ff' });
  attachHoverGlow(btnPlay, () => state.playing, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnExplode, () => state.exploded, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnSpeedDown, () => false, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnSpeedUp, () => false, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnSound, () => state.soundOn, IDLE_BTN, HOVER_BTN);
  [btnFactPrev, btnFactNext, btnCmpPrev, btnCmpNext, btnMPrev, btnMNext].forEach((b) => attachHoverGlow(b, () => false, IDLE_BTN, HOVER_BTN));
  [btnFactClose, btnMClose].forEach((b) => attachHoverGlow(b, () => false, { fill: '#17142b', stroke: '#6c588e', text: '#e2d2ff' }, { fill: '#261f47', stroke: '#9f82d0', text: '#fff2ff' }));

  // Controls drag tracking + cancel glides / tour / comet chase when user orbits manually
  controls.addEventListener('start', () => {
    state.isDragging = true;
    if (state.camAnim) {
      state.camAnim = null;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    }
    if (state.tourActive || state.chaseComet) {
      state.tourActive = false;
      state.chaseComet = false;
      stopSpeech();
      updateNavStyles();
      if (state.selectedId) updateFactsCard(getBodyById(state.selectedId));
    }
  });
  controls.addEventListener('end', () => {
    state.isDragging = false;
  });

  // Wire UI buttons
  Object.entries(viewButtons).forEach(([key, el]) => {
    el?.addEventListener('click', (e) => {
      e.preventDefault();
      state.chaseComet = false;
      flyToPreset(key);
    });
  });
  btnTour?.addEventListener('click', (e) => { e.preventDefault(); state.chaseComet = false; toggleTour(); });
  btnChaseComet?.addEventListener('click', (e) => { e.preventDefault(); toggleChaseComet(); });
  btnPhoto?.addEventListener('click', (e) => { e.preventDefault(); togglePhotoMode(); });
  btnPhotoSave?.addEventListener('click', (e) => { e.preventDefault(); downloadPhotoPng(); });
  btnPhotoExit?.addEventListener('click', (e) => { e.preventDefault(); togglePhotoMode(false); });
  btnGuides?.addEventListener('click', (e) => { e.preventDefault(); toggleGuides(); });
  btnRadar?.addEventListener('click', (e) => { e.preventDefault(); toggleRadar(); });
  btnEventAlign?.addEventListener('click', (e) => { e.preventDefault(); triggerAlignmentEvent('syzygy'); });
  btnEventEclipse?.addEventListener('click', (e) => { e.preventDefault(); triggerAlignmentEvent('eclipse'); });
  btnEventHalley?.addEventListener('click', (e) => { e.preventDefault(); triggerAlignmentEvent('perihelion'); });
  btnMeteors?.addEventListener('click', (e) => {
    e.preventDefault();
    triggerMeteorBurst();
    state.constellationPulse = 1.0;
    audio.chime(880.0);
    if (readoutEl) readoutEl.textContent = 'Meteor Shower Burst! · Watch streaks sweep space';
  });
  btnVoice?.addEventListener('click', (e) => { e.preventDefault(); toggleVoice(); });
  btnReset?.addEventListener('click', (e) => { e.preventDefault(); resetAll(); });
  btnPlay?.addEventListener('click', (e) => { e.preventDefault(); togglePlay(); });
  btnExplode?.addEventListener('click', (e) => { e.preventDefault(); toggleExplode(); });
  btnSound?.addEventListener('click', (e) => { e.preventDefault(); toggleSound(); });
  btnFactCompare?.addEventListener('click', (e) => { e.preventDefault(); toggleCompareMode(); });
  btnCmpPrev?.addEventListener('click', (e) => { e.preventDefault(); swapCompareTarget(-1); });
  btnCmpNext?.addEventListener('click', (e) => { e.preventDefault(); swapCompareTarget(1); });

  // Interactive inline SVG Time Travel Scrubber pointer drag
  if (timeScrubSvg) {
    const scrubFromClientX = (clientX) => {
      const rect = timeScrubSvg.getBoundingClientRect();
      const svgX = ((clientX - rect.left) / Math.max(1, rect.width)) * 142;
      const norm = Math.max(0, Math.min(1, (svgX - 48) / (130 - 48)));
      const offsetYears = TIME_TRAVEL.minOffsetYears + norm * (TIME_TRAVEL.maxOffsetYears - TIME_TRAVEL.minOffsetYears);
      state.simTime = yearOffsetToSimTime(offsetYears);
      syncTimeScrubber();
    };
    timeScrubSvg.addEventListener('pointerdown', (e) => {
      state.isScrubbing = true;
      timeScrubSvg.setPointerCapture?.(e.pointerId);
      scrubFromClientX(e.clientX);
    });
    timeScrubSvg.addEventListener('pointermove', (e) => {
      if (!state.isScrubbing) return;
      scrubFromClientX(e.clientX);
    });
    const endScrub = () => { state.isScrubbing = false; };
    timeScrubSvg.addEventListener('pointerup', endScrub);
    timeScrubSvg.addEventListener('pointercancel', endScrub);
  }

  Object.entries(moodButtons).forEach(([key, el]) => {
    el?.addEventListener('click', (e) => {
      e.preventDefault();
      state.moodKey = key;
      document.body.setAttribute('data-mood', key);
      updateNavStyles();
      state.constellationPulse = 1.2;
      state.solarSurge = 0.7;
      state.warpFactor = 0.45;
      triggerPulse(_vec3.set(0, 0, 0), MOOD_ACCENTS[key]?.stroke || '#b388ff', '#ffe2a8');
      triggerMeteorBurst();
      audio.chime(key === 'dawn' ? 659.25 : key === 'golden' ? 587.33 : 493.88);
    });
  });

  function setSpeed(next) {
    state.speed = clampSpeed(next);
    if (speedReadoutEl) speedReadoutEl.textContent = `${state.speed.toFixed(1)}x`;
    state.solarSurge = Math.max(state.solarSurge, 0.55);
    triggerPulse(_vec3.set(0, 0, 0), '#ffd984', '#7ec8ff');
  }
  btnSpeedDown?.addEventListener('click', (e) => { e.preventDefault(); setSpeed(state.speed - 0.2); });
  btnSpeedUp?.addEventListener('click', (e) => { e.preventDefault(); setSpeed(state.speed + 0.2); });

  const handlePrev = (e) => { e.preventDefault(); focusBody(state.selectedId ? getAdjacentBodyId(state.selectedId, -1) : 'voyager'); };
  const handleNext = (e) => { e.preventDefault(); focusBody(state.selectedId ? getAdjacentBodyId(state.selectedId, 1) : 'sun'); };
  const handleClose = (e) => { e.preventDefault(); clearFocus(true); };
  btnFactPrev?.addEventListener('click', handlePrev);
  btnMPrev?.addEventListener('click', handlePrev);
  btnFactNext?.addEventListener('click', handleNext);
  btnMNext?.addEventListener('click', handleNext);
  btnFactClose?.addEventListener('click', handleClose);
  btnMClose?.addEventListener('click', handleClose);

  // Keyboard shortcuts for effortless exploration
  const DIGIT_KEYS = {
    '0': 'sun',
    '1': 'mercury',
    '2': 'venus',
    '3': 'earth',
    '4': 'mars',
    '5': 'jupiter',
    '6': 'saturn',
    '7': 'uranus',
    '8': 'neptune',
    '9': 'pluto',
  };
  window.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
      return;
    }
    const lower = e.key.toLowerCase();
    if (DIGIT_KEYS[e.key]) {
      state.tourActive = false;
      focusBody(DIGIT_KEYS[e.key]);
    } else if (lower === 'c') {
      state.tourActive = false;
      focusBody('comet');
    } else if (lower === 'v') {
      state.tourActive = false;
      focusBody('voyager');
    } else if (e.key === 'ArrowRight') {
      focusBody(state.selectedId ? getAdjacentBodyId(state.selectedId, 1) : 'sun');
    } else if (e.key === 'ArrowLeft') {
      focusBody(state.selectedId ? getAdjacentBodyId(state.selectedId, -1) : 'voyager');
    } else if (lower === 't') {
      state.chaseComet = false;
      toggleTour();
    } else if (lower === 'f') {
      toggleChaseComet();
    } else if (lower === 'g') {
      toggleGuides();
    } else if (lower === 'b') {
      triggerMeteorBurst();
      state.constellationPulse = 1.0;
      audio.chime(880.0);
    } else if (lower === 'p') {
      togglePhotoMode();
    } else if (lower === 'n') {
      toggleVoice();
    } else if (lower === 'e') {
      toggleExplode();
    } else if (lower === 'x') {
      toggleCompareMode();
    } else if (lower === 'r') {
      resetAll();
    } else if (lower === 'm') {
      toggleSound();
    } else if (e.key === 'Escape') {
      if (state.photoMode) togglePhotoMode(false);
      else clearFocus(true);
    }
  });

  // Raycast clicking on any planet, dwarf planet, comet, Voyager, or Sun
  const raycaster = new THREE.Raycaster();
  let pointerDownX = 0;
  let pointerDownY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 6) return;
    const rect = canvas.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(_pointer, camera);
    const hits = raycaster.intersectObjects(interactables, false);
    if (hits.length > 0) {
      const info = hits[0].object.userData;
      if (info && info.bodyId) {
        state.tourActive = false;
        focusBody(info.bodyId);
      }
    }
  });

  function updateLighting(dt) {
    const mood = LIGHTING_MOODS[state.moodKey] || LIGHTING_MOODS.twilight;
    const alpha = 1 - Math.exp(-3.2 * dt);
    skyDome.material.uniforms.uTopColor.value.lerp(_color.set(mood.skyTop), alpha);
    skyDome.material.uniforms.uMidColor.value.lerp(_color.set(mood.skyMid), alpha);
    skyDome.material.uniforms.uHorizonColor.value.lerp(_color.set(mood.skyHorizon), alpha);
    skyDome.material.uniforms.uNebulaA.value.lerp(_color.set(mood.nebulaA), alpha);
    skyDome.material.uniforms.uNebulaB.value.lerp(_color.set(mood.nebulaB), alpha);
    skyDome.material.uniforms.uDustTint.value.lerp(_color.set(mood.dustTint), alpha);
    skyDome.material.uniforms.uStarOpacity.value = damp(skyDome.material.uniforms.uStarOpacity.value, mood.starOpacity, 3.2, dt);
    scene.background.lerp(_color.set(mood.skyTop), alpha);
  }

  let elapsedTotal = 0;

  function updateScene(dt) {
    elapsedTotal += dt;
    const simDt = state.playing && !state.isScrubbing ? dt * state.speed : 0;
    state.simTime += simDt;
    const t = state.simTime;
    if (!state.isScrubbing) syncTimeScrubber();

    state.explodeFactor = damp(state.explodeFactor, state.exploded ? 1 : 0, 3.8, dt);
    state.solarSurge = damp(state.solarSurge, 0, 2.2, dt);
    state.constellationPulse = damp(state.constellationPulse, 0, 1.8, dt);
    state.asteroidGlow = damp(state.asteroidGlow, 0, 1.9, dt);
    state.warpFactor = damp(state.warpFactor, 0, 2.1, dt);
    if (state.showerBurstTimer > 0) state.showerBurstTimer = Math.max(0, state.showerBurstTimer - dt);
    if (state.orbitWave.active) {
      state.orbitWave.age += dt;
      if (state.orbitWave.age >= state.orbitWave.duration) state.orbitWave.active = false;
    }

    // Sky, warp-boosted drifting starfield, bokeh stardust & glowing constellations
    skyDome.material.uniforms.uTime.value = elapsedTotal;
    state.starYawOffset += dt * (0.008 + state.warpFactor * 0.24);
    starfield.rotation.y = state.starYawOffset;
    starfield.material.opacity = 0.94 + state.warpFactor * 0.06;
    animatedStardust.rotation.y = -elapsedTotal * 0.014;
    animatedStardust.rotation.x = Math.sin(elapsedTotal * 0.08) * 0.04;
    animatedStardust.material.opacity = 0.52 + Math.sin(elapsedTotal * 0.9) * 0.08 + state.warpFactor * 0.18;
    constellations.group.rotation.y = elapsedTotal * 0.003;
    constellations.lineMat.opacity = 0.26 + state.constellationPulse * 0.44 + Math.sin(elapsedTotal * 1.4) * 0.04;

    // Animated Sun + pulsing corona + diffraction lens flare rays + plasma flares
    sunObj.sunUniforms.uTime.value = elapsedTotal;
    sunObj.coronaUniforms.uTime.value = elapsedTotal;
    sunObj.glowSprite.scale.setScalar(SUN_DATA.size * (6.2 + Math.sin(elapsedTotal * 1.8) * 0.25 + state.solarSurge * 1.8));
    if (sunObj.lensSprite && sunObj.lensMat) {
      sunObj.lensMat.rotation = elapsedTotal * 0.035;
      const distToSun = camera.position.length();
      const flareFade = Math.min(1, Math.max(0.18, (distToSun - 6) / 38));
      sunObj.lensMat.opacity = (0.34 + state.solarSurge * 0.28 + Math.sin(elapsedTotal * 2.1) * 0.05) * flareFade;
      sunObj.lensSprite.scale.setScalar(SUN_DATA.size * (11.2 + state.solarSurge * 2.8));
    }
    sunObj.flares.forEach((f) => {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTotal * f.speed + f.phase);
      const sBoost = 1 + state.solarSurge * 0.42;
      f.mesh.scale.set((0.82 + pulse * 0.44) * sBoost, (0.78 + pulse * 0.52) * sBoost, 1.0);
      f.mat.opacity = Math.min(0.95, 0.22 + pulse * 0.52 + state.solarSurge * 0.28);
      f.pivot.rotation.y += simDt * 0.04;
    });

    // Update all 8 planets, Earth city lights, Saturn ring shadow uniform, trails & moons
    solarSystem.planets.forEach((p, idx) => {
      const [px, py, pz] = computeOrbitPosition(p.def, t, state.explodeFactor);
      p.root.position.set(px, py, pz);
      p.mesh.rotation.y = t * p.def.spinSpeed;
      if (p.cloudMesh) p.cloudMesh.rotation.y = t * (p.def.spinSpeed * 1.24);
      if (p.cityMat) {
        _vec3c.set(-px, -py, -pz).normalize();
        p.cityMat.uniforms.uSunDir.value.copy(_vec3c);
      }
      if (p.saturnRingMat) {
        p.saturnRingMat.uniforms.uPlanetPos.value.set(px, py, pz);
      }

      const waveGlow = state.orbitWave.active ? computeOrbitWaveGlow(idx, state.orbitWave.age, state.orbitWave.mode) : 0;
      const isSelected = state.selectedId === p.def.id;
      const targetEmissive = (isSelected ? 0.16 : 0.025) + waveGlow * 0.42;
      p.bodyMat.emissiveIntensity = damp(p.bodyMat.emissiveIntensity, targetEmissive, 8, dt);
      const targetHaloOpacity = isSelected ? 0.24 + Math.sin(elapsedTotal * 2.8) * 0.06 : waveGlow * 0.46;
      p.selectHalo.material.opacity = damp(p.selectHalo.material.opacity, targetHaloOpacity, 8, dt);

      const tPos = p.trailGeo.attributes.position.array;
      const trailSpan = Math.min(2.6, 0.9 / Math.max(0.12, p.def.speed));
      for (let s = 0; s < TRAIL_SEGMENTS; s += 1) {
        const [tx, ty, tz] = computeOrbitPosition(p.def, t - (s / (TRAIL_SEGMENTS - 1)) * trailSpan, state.explodeFactor);
        tPos[s * 3] = tx;
        tPos[s * 3 + 1] = ty;
        tPos[s * 3 + 2] = tz;
      }
      p.trailGeo.attributes.position.needsUpdate = true;
      p.trailLine.material.opacity = Math.min(1.0, 0.62 + waveGlow * 0.36);

      const guideScale = 1 + state.explodeFactor * 0.34;
      solarSystem.orbitGuides[idx].line.scale.setScalar(guideScale);
      p.guideMat.opacity = Math.min(0.95, (isSelected ? 0.42 : 0.16 * (1 - state.explodeFactor * 0.3)) + waveGlow * 0.68);

      p.moons.forEach((m) => {
        const ma = t * m.speed + m.phase;
        const mTilt = m.tilt || 0.05;
        m.mesh.position.set(Math.cos(ma) * m.dist, Math.sin(ma) * m.dist * mTilt * 2.2, Math.sin(ma) * m.dist);
        if (m.spinMesh) m.spinMesh.rotation.y = t * 0.6 + m.phase;
        if (m.plume) {
          const pArr = m.plume.geo.attributes.position.array;
          for (let pi = 0; pi < m.plume.seeds.length; pi += 1) {
            const sd = m.plume.seeds[pi];
            const k = (elapsedTotal * 0.85 + sd.phase) % 1;
            pArr[pi * 3] = sd.spreadX * k * 2.4;
            pArr[pi * 3 + 1] = -m.plume.radius - k * sd.len;
            pArr[pi * 3 + 2] = sd.spreadZ * k * 2.4;
          }
          m.plume.geo.attributes.position.needsUpdate = true;
        }
      });

      if (p.stormMat) p.stormMat.uniforms.uTime.value = elapsedTotal;
      if (p.hexagonMat) p.hexagonMat.uniforms.uTime.value = elapsedTotal;
      if (p.auroraMat) p.auroraMat.uniforms.uTime.value = elapsedTotal;

      if (p.eclipseMat) {
        for (let mi = 0; mi < 4; mi += 1) {
          const m = p.moons[mi];
          const posUniform = p.eclipseMat.uniforms[`uMoonPos${mi}`];
          const radUniform = p.eclipseMat.uniforms[`uMoonRad${mi}`];
          if (m && posUniform && radUniform) {
            m.mesh.getWorldPosition(_vec3b);
            posUniform.value.copy(_vec3b);
            radUniform.value = m.size;
          } else if (posUniform && radUniform) {
            posUniform.value.set(999, 999, 999);
            radUniform.value = 0.0;
          }
        }
      }
    });

    if (Math.floor(elapsedTotal * 6) !== Math.floor((elapsedTotal - dt) * 6)) {
      syncRadarAndLightSpeed();
    }

    // Update Ceres, Pluto + Charon, Comet Halley (dual tails away from Sun!), and Voyager 1
    Object.values(extraBodies.entries).forEach((entry) => {
      const d = entry.def;
      let ex; let ey; let ez;
      if (d.id === 'comet') {
        [ex, ey, ez] = computeCometPosition(d, t, state.explodeFactor);
        entry.guideLine.scale.setScalar(1 + state.explodeFactor * 0.2);
      } else {
        [ex, ey, ez] = computeOrbitPosition(d, t, state.explodeFactor);
        entry.guideLine.scale.setScalar(1 + state.explodeFactor * 0.34);
      }
      entry.root.position.set(ex, ey, ez);

      const isSelected = state.selectedId === d.id;
      entry.selectHalo.material.opacity = damp(entry.selectHalo.material.opacity, isSelected ? 0.16 + Math.sin(elapsedTotal * 3.0) * 0.05 : 0, 8, dt);
      entry.guideMat.opacity = isSelected ? 0.48 : d.id === 'comet' ? 0.22 : 0.14;

      if (d.id === 'ceres' || d.id === 'pluto') {
        entry.mesh.rotation.y = t * d.spinSpeed;
        if (entry.bodyMat) entry.bodyMat.emissiveIntensity = damp(entry.bodyMat.emissiveIntensity, isSelected ? 0.18 : 0.025, 8, dt);
        if (entry.charon) {
          const ca = t * 1.5;
          entry.charon.position.set(Math.cos(ca) * 0.85, Math.sin(ca) * 0.18, Math.sin(ca) * 0.85);
        }
      } else if (d.id === 'comet') {
        entry.mesh.rotation.set(t * 0.6, t * 0.85, 0);
        if (entry.tailGroup) {
          _vec3c.set(ex, ey, ez).normalize();
          entry.tailGroup.quaternion.setFromUnitVectors(_up, _vec3c);
        }
      } else if (d.id === 'voyager') {
        entry.mesh.rotation.y = Math.atan2(-ex, -ez) + Math.sin(elapsedTotal * 0.3) * 0.12;
        if (entry.beaconMat) entry.beaconMat.opacity = Math.sin(elapsedTotal * 4.5) > 0.2 ? 0.98 : 0.18;
      }
    });

    // Tumbling rocky Asteroid Belt between Mars and Jupiter
    asteroidBelt.mesh.material.emissive.set('#684f34');
    asteroidBelt.mesh.material.emissiveIntensity = state.asteroidGlow * 0.65;
    const beltExpand = 1 + state.explodeFactor * 0.28;
    for (let i = 0; i < asteroidBelt.data.length; i += 1) {
      const a = asteroidBelt.data[i];
      const ang = a.angle + t * a.speed;
      const r = a.r * beltExpand;
      _dummy.position.set(Math.cos(ang) * r, a.y + Math.sin(ang * 2.0 + i) * 0.12, Math.sin(ang) * r);
      _dummy.rotation.set(a.rx + t * a.spinX, a.ry + t * a.spinY, 0);
      _dummy.scale.set(a.sx, a.sy, a.sz);
      _dummy.updateMatrix();
      asteroidBelt.mesh.setMatrixAt(i, _dummy.matrix);
    }
    asteroidBelt.mesh.instanceMatrix.needsUpdate = true;

    // Outer icy Kuiper Belt past Neptune
    const kuiperExpand = 1 + state.explodeFactor * 0.22;
    for (let i = 0; i < kuiperBelt.data.length; i += 1) {
      const k = kuiperBelt.data[i];
      const ang = k.angle + t * k.speed;
      const r = k.r * kuiperExpand;
      _dummy.position.set(Math.cos(ang) * r, k.y + Math.sin(ang * 1.5 + i) * 0.16, Math.sin(ang) * r);
      _dummy.rotation.set(k.rx + t * k.spinX, k.ry + t * k.spinY, 0);
      _dummy.scale.set(k.sx, k.sy, k.sz);
      _dummy.updateMatrix();
      kuiperBelt.mesh.setMatrixAt(i, _dummy.matrix);
    }
    kuiperBelt.mesh.instanceMatrix.needsUpdate = true;

    // Expanding shockwave pulse rings
    pulseWaves.forEach((w) => {
      if (w.age < w.duration) {
        w.age += dt;
        const ps = computePulseState(w.age, w.duration);
        w.mesh.scale.set(ps.scale, ps.scale, 1.0);
        w.mesh.material.opacity = ps.opacity * 0.56;
      } else {
        w.mesh.material.opacity = 0;
      }
    });

    // Tapered glowing shooting star streaks & multi-wave burst shower
    meteorShower.meteors.forEach((m) => {
      if (state.showerBurstTimer > 0 && m.burstAge < 2.2) {
        m.burstAge += dt * (m.speedScale || 1);
        if (m.burstAge >= 0) {
          const p = m.burstAge / 1.75;
          if (p <= 1) {
            m.mesh.position.set(m.startX + p * 210, m.y - p * 54, m.z);
            m.mat.opacity = Math.sin(p * Math.PI) * 0.96;
          } else {
            m.mat.opacity = 0;
          }
        }
      } else {
        const localT = (elapsedTotal * (m.speedScale || 1) + m.delay) % m.cycle;
        if (localT < 1.5) {
          const p = localT / 1.5;
          m.mesh.position.set(m.startX + p * 195, m.y - p * 46, m.z);
          m.mat.opacity = Math.sin(p * Math.PI) * 0.56;
        } else {
          m.mat.opacity = 0;
        }
      }
    });

    // Auto-pilot cinematic tour timer (holds softly if voice narration is speaking)
    if (state.tourActive && !state.camAnim) {
      state.tourTimer += dt;
      const isSpeaking =
        state.voiceOn && typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking;
      if (state.tourTimer >= TOUR_DWELL_SECONDS && (!isSpeaking || state.tourTimer >= 8.0)) {
        focusBody(getAdjacentBodyId(state.selectedId, 1));
      }
    }

    // Smooth free-fly chase camera riding behind Comet Halley, curved Bezier glides, or tracking
    if (state.chaseComet && extraBodies.entries.comet) {
      const cp = extraBodies.entries.comet.root.position;
      const pose = computeCometChasePose([cp.x, cp.y, cp.z], elapsedTotal);
      camera.position.x = damp(camera.position.x, pose.position[0], 3.8, dt);
      camera.position.y = damp(camera.position.y, pose.position[1], 3.8, dt);
      camera.position.z = damp(camera.position.z, pose.position[2], 3.8, dt);
      controls.target.x = damp(controls.target.x, pose.target[0], 4.8, dt);
      controls.target.y = damp(controls.target.y, pose.target[1], 4.8, dt);
      controls.target.z = damp(controls.target.z, pose.target[2], 4.8, dt);
    } else if (state.camAnim) {
      const anim = state.camAnim;
      anim.elapsed += dt;
      const rawT = Math.min(1, anim.elapsed / anim.duration);
      const eased = easeInOutCubic(rawT);

      let endTarget = anim.endTarget;
      let endPos = anim.p2;
      if (anim.type === 'focus') {
        getBodyWorldPosition(anim.bodyId, _vec3b);
        endTarget = [_vec3b.x, _vec3b.y, _vec3b.z];
        endPos = [_vec3b.x + anim.offset[0], _vec3b.y + anim.offset[1], _vec3b.z + anim.offset[2]];
        state.lastTrackedPos.copy(_vec3b);
      }

      const [cx, cy, cz] = evaluateBezierArc(anim.p0, anim.ctrl, endPos, eased);
      camera.position.set(cx, cy, cz);
      controls.target.set(
        anim.startTarget[0] + (endTarget[0] - anim.startTarget[0]) * eased,
        anim.startTarget[1] + (endTarget[1] - anim.startTarget[1]) * eased,
        anim.startTarget[2] + (endTarget[2] - anim.startTarget[2]) * eased
      );
      camera.fov = computeTransitionFov(baseFov, anim.fovBoost, rawT);
      camera.updateProjectionMatrix();

      if (rawT >= 1) {
        state.camAnim = null;
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
      }
    } else {
      if (state.selectedId && state.hasTrackedPos) {
        getBodyWorldPosition(state.selectedId, _vec3b);
        const dx = _vec3b.x - state.lastTrackedPos.x;
        const dy = _vec3b.y - state.lastTrackedPos.y;
        const dz = _vec3b.z - state.lastTrackedPos.z;
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
        controls.target.x += dx;
        controls.target.y += dy;
        controls.target.z += dz;
        state.lastTrackedPos.copy(_vec3b);
      }

      // Subtle idle camera drift around current target when user is not dragging or touring
      if (!state.isDragging && !state.tourActive) {
        const angle = dt * 0.032;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const ox = camera.position.x - controls.target.x;
        const oz = camera.position.z - controls.target.z;
        camera.position.x = controls.target.x + (ox * cosA - oz * sinA);
        camera.position.z = controls.target.z + (ox * sinA + oz * cosA);
      }
    }

    updateLighting(dt);
    controls.update();
  }

  let prevMs = performance.now();
  function afterDraw(cb) {
    if (isSoftwareGl) {
      setTimeout(() => requestAnimationFrame(cb), 16);
    } else {
      requestAnimationFrame(cb);
    }
  }

  function tick(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) / 1000));
    prevMs = nowMs;
    updateScene(dt);
    renderer.render(scene, camera);
    afterDraw(tick);
  }

  updateNavStyles();
  updateScene(0.016);
  renderer.render(scene, camera);
  afterDraw(tick);
}

initApp();
