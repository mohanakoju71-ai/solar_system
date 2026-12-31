import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ASTEROID_BELT,
  CAMERA_PRESETS,
  LIGHTING_MOODS,
  PLANET_DEFS,
  SUN_DATA,
  TOUR_DWELL_SECONDS,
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

// Pre-allocated scratch math objects (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _vec3c = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _color = new THREE.Color();
const _dummy = new THREE.Object3D();

const TRAIL_SEGMENTS = 56;

/**
 * Generates a soft radial glow texture for stars, solar corona, and dust sprites.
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
 * Creates rich procedural surface textures for all 8 Solar System planets and moons.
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
    // Stylized continents
    for (let i = 0; i < 36; i += 1) {
      ctx.fillStyle = rng() > 0.28 ? '#3d8f56' : '#a89660';
      const x = rng() * w;
      const y = 32 + rng() * (h - 64);
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + rng() * 38, 10 + rng() * 20, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Polar ice caps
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
  } else if (def.id === 'jupiter') {
    const bands = ['#8d6446', '#e2ccb0', '#b8845a', '#f2e0c4', '#9e6244', '#ebd3b2', '#aa7c56', '#d8b48e'];
    let y = 0;
    let idx = 0;
    while (y < h) {
      const bh = 10 + rng() * 20;
      ctx.fillStyle = bands[idx % bands.length];
      ctx.fillRect(0, y, w, bh);
      // Turbulent band swirls
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,244,224,0.18)' : 'rgba(92,52,32,0.18)';
      for (let s = 0; s < 5; s += 1) {
        ctx.beginPath();
        ctx.ellipse(rng() * w, y + bh * 0.5, 22 + rng() * 48, bh * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      y += bh;
      idx += 1;
    }
    // Iconic Great Red Spot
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
    // Great Dark Spot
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
  // City clusters across temperate latitudes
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
    const t = x / (w - 1); // 0 = inner edge, 1 = outer edge
    let r = 225;
    let g = 198;
    let b = 152;
    let a = 0;
    const fine = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 95) + (rng() - 0.5) * 0.08;

    if (t > 0.03 && t < 0.18) {
      // Inner dusty C ring
      a = 0.24 * fine;
      r = 166; g = 148; b = 122;
    } else if (t >= 0.18 && t < 0.56) {
      // Bright dense B ring
      const ridge = 0.72 + 0.28 * Math.sin((t - 0.18) * 32);
      a = Math.min(0.95, 0.88 * fine * ridge);
      r = 244; g = 222; b = 178;
    } else if (t >= 0.56 && t < 0.635) {
      // Crisp Cassini Division
      a = 0.04;
    } else if (t >= 0.635 && t < 0.875) {
      // A ring with narrow Encke gap
      if (t > 0.81 && t < 0.825) {
        a = 0.06;
      } else {
        a = 0.66 * fine;
        r = 222; g = 204; b = 170;
      }
    } else if (t > 0.91 && t < 0.945) {
      // Delicate outer F ring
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
 * Swirling deep-space galaxy nebula dome shader with dense cosmic dust & twinkling stars.
 * No ground plane and no background sun disc.
 */
function createGalaxySkyDome(mood) {
  const geo = new THREE.SphereGeometry(260, 48, 32);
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
        baseCol = mix(baseCol, uHorizonColor, milkyBand * 0.54);

        vec2 sphereUv = vec2(atan(dir.z, dir.x) * 1.65, dir.y * 3.1);
        float n1 = fbm(sphereUv * 1.2 + vec2(uTime * 0.008, -uTime * 0.004));
        float n2 = fbm(sphereUv * 2.25 - vec2(uTime * 0.006, uTime * 0.005) + n1 * 1.45);
        float dustRift = smoothstep(0.45, 0.78, fbm(sphereUv * 3.4 + vec2(4.2, -1.7)));

        float nebMaskA = smoothstep(0.34, 0.86, n1) * (0.28 + 0.72 * milkyBand);
        float nebMaskB = smoothstep(0.42, 0.90, n2) * (0.24 + 0.76 * milkyBand);

        vec3 col = baseCol;
        col += uNebulaA * nebMaskA * 0.66;
        col += uNebulaB * nebMaskB * 0.56;
        col += uDustTint * pow(milkyBand, 2.4) * n2 * 0.34;
        // Dark cosmic dust lanes carving realistic Milky Way depth
        col *= (1.0 - dustRift * milkyBand * 0.38);

        // Layer 1: bright circular twinkling foreground stars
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

        // Layer 2: denser fine stardust across the galaxy band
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
  const count = 3600;
  const rng = createSeededRng(774123);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    const inBand = rng() < 0.45;
    const r = 42 + rng() * 145;
    const theta = rng() * Math.PI * 2;
    const phi = inBand ? Math.PI / 2 + (rng() - 0.5) * 0.58 : Math.acos(2 * rng() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) * (inBand ? 1.4 : 1.0);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = rng();
    if (tint < 0.34) {
      _color.set('#cce4ff');
    } else if (tint < 0.66) {
      _color.set('#ffffff');
    } else if (tint < 0.84) {
      _color.set('#ffe2b2');
    } else {
      _color.set('#dcb8ff');
    }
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
    size: 0.92,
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
 * 6 stylized constellation star patterns wrapped around the outer celestial sphere.
 */
function createConstellations() {
  const group = new THREE.Group();
  const radius = 152;
  const patterns = [
    // Orion-inspired
    {
      yaw: 0.4,
      pitch: 0.25,
      stars: [[-10, 12], [9, 10], [-3, 0], [0, -1], [3, -2], [-9, -13], [10, -12]],
      edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
    },
    // Cassiopeia W
    {
      yaw: -0.95,
      pitch: 0.48,
      stars: [[-16, 4], [-8, -6], [0, 2], [8, -7], [16, 5]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
    },
    // Big Dipper
    {
      yaw: 1.9,
      pitch: 0.4,
      stars: [[-18, 6], [-10, 8], [-3, 3], [2, -2], [2, -10], [12, -10], [13, -1]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
    },
    // Cygnus cross
    {
      yaw: 3.15,
      pitch: 0.28,
      stars: [[0, 16], [0, 3], [0, -14], [-14, 3], [14, 3]],
      edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
    },
    // Leo sickle
    {
      yaw: -2.25,
      pitch: 0.16,
      stars: [[-12, -8], [4, -8], [12, -2], [6, 6], [1, 12], [-6, 10], [-4, 2]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3], [6, 0]],
    },
    // Scorpius arc
    {
      yaw: -0.25,
      pitch: -0.32,
      stars: [[-12, 10], [-4, 5], [2, 0], [5, -7], [1, -13], [-5, -14], [-8, -9]],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]],
    },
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
    size: 3.1,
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
 * Builds the blazing animated Sun with granulation shader, corona halo, lens glow,
 * and 6 erupting plasma prominence flare loops.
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

  // Volumetric BackSide corona halo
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
        // BackSide normal faces away from camera near edge (dot -> 0) and toward -1 at center
        float viewFacing = max(0.0, -dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)));
        float falloff = pow(viewFacing, 3.2);
        float pulse = 0.88 + 0.12 * sin(uTime * 2.1 + vPos.y * 1.3 + vPos.x * 0.9);
        vec3 col = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.84, 0.42), pow(viewFacing, 1.5));
        gl_FragColor = vec4(col, falloff * 0.78 * pulse);
      }
    `,
  });
  const coronaMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_DATA.size * 2.15, 36, 24), coronaMat);
  sunGroup.add(coronaMesh);

  // Soft wide solar glow sprite
  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeRadialGlowTexture('rgba(255,244,200,0.85)', 'rgba(255,152,48,0.28)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.72,
    })
  );
  glowSprite.scale.setScalar(SUN_DATA.size * 6.4);
  sunGroup.add(glowSprite);

  // 6 animated solar plasma prominence flare loop arches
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

  return { sunGroup, sunUniforms, coronaUniforms, glowSprite, flares };
}

/**
 * Builds Earth's specialized day/night city-lights shell shader facing the Sun at (0,0,0).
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
        float nightMask = smoothstep(0.18, -0.32, dot(normalize(vWorldNormal), normalize(uSunDir)));
        vec3 cities = texture2D(uCityMap, vUv).rgb;
        gl_FragColor = vec4(cities * 1.45, nightMask * length(cities));
      }
    `,
  });
}

/**
 * Builds a subtle Fresnel atmosphere rim shader around planets.
 */
function createAtmosphereRim(radius, hexColor, strength = 0.55) {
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
 * Builds all 8 planets with moons, Earth clouds/city lights, Saturn's sharp radial rings,
 * faint orbital guides, and dynamic fading comet-like orbit trails.
 */
function buildSolarSystemPlanets(interactables) {
  const group = new THREE.Group();
  const planets = [];
  const orbitGuides = [];
  const saturnRingTex = createSaturnRingTexture();
  const earthCloudTex = createEarthCloudTexture();
  const earthCityTex = createEarthCityLightsTexture();

  PLANET_DEFS.forEach((def) => {
    // Subtle circular orbital guide ring
    const guidePts = [];
    for (let i = 0; i <= 128; i += 1) {
      const a = (i / 128) * Math.PI * 2;
      const z = Math.sin(a) * def.radius;
      guidePts.push(
        new THREE.Vector3(
          Math.cos(a) * def.radius,
          z * Math.sin(def.inclination),
          z * Math.cos(def.inclination)
        )
      );
    }
    const guideGeo = new THREE.BufferGeometry().setFromPoints(guidePts);
    const guideMat = new THREE.LineBasicMaterial({
      color: def.accent,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const guideLine = new THREE.Line(guideGeo, guideMat);
    group.add(guideLine);
    orbitGuides.push({ line: guideLine, mat: guideMat, def });

    // Dynamic fading orbit trail behind each planet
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

    // Planet pivot root
    const planetRoot = new THREE.Group();
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = def.tilt;
    planetRoot.add(tiltGroup);

    const tex = createPlanetTexture(def);
    const bodyMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: tex ? '#ffffff' : def.color,
      roughness: def.id === 'earth' ? 0.56 : 0.72,
      metalness: 0.04,
      emissive: def.color,
      emissiveIntensity: 0.08,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.size, 40, 32), bodyMat);
    mesh.userData = { bodyId: def.id, name: def.name };
    tiltGroup.add(mesh);
    interactables.push(mesh);

    let cloudMesh = null;
    let cityMat = null;

    if (def.id === 'earth') {
      cityMat = createEarthNightLightsMaterial(earthCityTex);
      const cityMesh = new THREE.Mesh(new THREE.SphereGeometry(def.size * 1.008, 36, 28), cityMat);
      tiltGroup.add(cityMesh);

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
      tiltGroup.add(createAtmosphereRim(def.size * 1.16, '#5cbaff', 0.68));
    } else if (def.id === 'venus') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.13, '#f7d288', 0.45));
    } else if (def.id === 'mars') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.12, '#ea7b52', 0.34));
    } else if (def.id === 'jupiter') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.1, '#f2d4ae', 0.28));
    } else if (def.id === 'neptune') {
      tiltGroup.add(createAtmosphereRim(def.size * 1.14, '#5a94ff', 0.56));
    }

    // Saturn sharp radial rings
    if (def.id === 'saturn') {
      const innerR = def.size * 1.28;
      const outerR = def.size * 2.52;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 128, 1);
      // Remap UVs radially from innerR..outerR into 0..1 across the 1024px strip
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i += 1) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const dist = Math.hypot(vx, vy);
        uvAttr.setXY(i, (dist - innerR) / (outerR - innerR), 0.5);
      }
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          map: saturnRingTex,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          opacity: 0.94,
        })
      );
      ringMesh.rotation.x = Math.PI / 2;
      tiltGroup.add(ringMesh);
    }

    // Uranus delicate tilted ring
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

    // Moons for Earth, Jupiter, Saturn, Neptune
    const moons = [];
    const moonSpecs = [];
    if (def.id === 'earth') moonSpecs.push({ size: 0.19, dist: 1.48, speed: 2.3, color: '#d4d0c8', phase: 0.4 });
    if (def.id === 'jupiter') {
      moonSpecs.push({ size: 0.18, dist: 2.42, speed: 1.85, color: '#e6d8bc', phase: 0.8 });
      moonSpecs.push({ size: 0.15, dist: 2.98, speed: 1.35, color: '#e8c468', phase: 3.1 });
    }
    if (def.id === 'saturn') moonSpecs.push({ size: 0.24, dist: 3.25, speed: 1.25, color: '#d8b47c', phase: 2.0 });
    if (def.id === 'neptune') moonSpecs.push({ size: 0.18, dist: 1.9, speed: -1.6, color: '#c8d6ea', phase: 1.2 });

    moonSpecs.forEach((ms) => {
      const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(ms.size, 18, 14),
        new THREE.MeshStandardMaterial({ color: ms.color, roughness: 0.85 })
      );
      planetRoot.add(moonMesh);
      moons.push({ mesh: moonMesh, ...ms });
    });

    // Delicate equatorial selection halo ring (sits softly outside rings without competing)
    const selectHalo = new THREE.Mesh(
      new THREE.TorusGeometry(def.size * (def.id === 'saturn' ? 2.75 : 1.55), 0.012, 8, 84),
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
 * 1,100 tumbling irregular rocky asteroids orbiting between Mars and Jupiter.
 */
function buildAsteroidBelt() {
  const rng = createSeededRng(20260401);
  const geo = new THREE.DodecahedronGeometry(0.11, 0);
  // Subtle vertex roughening for natural rocky silhouette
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
  const count = ASTEROID_BELT.count;
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const data = [];
  for (let i = 0; i < count; i += 1) {
    const r = ASTEROID_BELT.innerRadius + rng() * (ASTEROID_BELT.outerRadius - ASTEROID_BELT.innerRadius);
    const angle = rng() * Math.PI * 2;
    const y = (rng() - 0.5) * ASTEROID_BELT.verticalSpread;
    const speed = 0.14 + (1 - (r - ASTEROID_BELT.innerRadius) / 2.6) * 0.08 + rng() * 0.04;
    const sx = 0.45 + rng() * 1.45;
    const sy = sx * (0.6 + rng() * 0.65);
    const sz = sx * (0.6 + rng() * 0.65);
    data.push({
      r,
      angle,
      y,
      speed,
      sx,
      sy,
      sz,
      rx: rng() * Math.PI,
      ry: rng() * Math.PI,
      spinX: (rng() - 0.5) * 0.9,
      spinY: (rng() - 0.5) * 1.1,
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
 * 14 shooting stars / meteor streaks soaring across the deep-space cosmos.
 */
function createMeteorShower() {
  const group = new THREE.Group();
  const meteors = [];
  const rng = createSeededRng(88219);
  for (let i = 0; i < 14; i += 1) {
    const length = 5.5 + rng() * 7.5;
    const geo = new THREE.PlaneGeometry(length, 0.09);
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#e8f6ff' : '#ffe6b0',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.z = -0.24;
    group.add(mesh);
    meteors.push({
      mesh,
      mat,
      startX: -95 - rng() * 30,
      y: -30 + rng() * 75,
      z: -85 - rng() * 45,
      cycle: 5.5 + rng() * 8.5,
      delay: rng() * 9.0,
      burstAge: -1,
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
    waves.push({ mesh, age: 99, duration: i === 0 ? 1.55 : 1.9, yOffset: i === 0 ? 0 : 0.12 });
  }
  return waves;
}

/**
 * Procedural Web Audio synthesizer for deep cosmic ambient drone & gentle chimes.
 */
function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let enabled = false;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    [110, 164.81, 220].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 2 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.value = idx === 2 ? 0.04 : 0.075;
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start();
    });
    return ctx;
  }

  return {
    toggle() {
      const ac = ensureContext();
      if (!ac) return false;
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      enabled = !enabled;
      masterGain.gain.setTargetAtTime(enabled ? 0.24 : 0, ac.currentTime, 0.28);
      return enabled;
    },
    chime(freq = 523.25) {
      if (!enabled || !ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.5, now + 0.45);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.95);
    },
  };
}

/**
 * Splits short fun-fact text into two neat centered lines for the inline SVG card.
 */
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
 * Paints an inline SVG pill button (pure SVG DOM attributes, ZERO CSS).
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
 * Main application bootstrap.
 */
function initApp() {
  const canvas = document.getElementById('scene-canvas');
  if (!canvas) return;

  const topBar = document.getElementById('top-bar');
  const bottomBar = document.getElementById('bottom-bar');
  const factsCell = document.getElementById('facts-cell');
  const factsRowMobile = document.getElementById('facts-row-mobile');
  const readoutEl = document.getElementById('selected-readout');
  const speedReadoutEl = document.getElementById('speed-readout');

  const btnPlay = document.getElementById('btn-play');
  const btnExplode = document.getElementById('btn-explode');
  const btnReset = document.getElementById('btn-reset');
  const btnSound = document.getElementById('btn-sound');
  const btnSpeedDown = document.getElementById('btn-speed-down');
  const btnSpeedUp = document.getElementById('btn-speed-up');
  const btnTour = document.getElementById('btn-tour');

  const btnFactPrev = document.getElementById('btn-fact-prev');
  const btnFactNext = document.getElementById('btn-fact-next');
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

  // Detect WebGL software renderer (SwiftShader) so we pace frames cleanly without changing visuals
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
  renderer.toneMappingExposure = 1.16;
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  const initialMood = LIGHTING_MOODS.twilight;
  scene.background = new THREE.Color(initialMood.skyTop);

  const baseFov = 46;
  const camera = new THREE.PerspectiveCamera(baseFov, 16 / 9, 0.25, 420);
  camera.position.set(...CAMERA_PRESETS.overview.position);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.6;
  controls.maxDistance = 128;
  controls.target.set(...CAMERA_PRESETS.overview.target);
  controls.update();

  // Warm solar point light at center + soft cosmic fill lights so night rims still pop cinematically
  const sunLight = new THREE.PointLight('#ffe2a8', 6.2, 160, 0.35);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight('#88a8ff', '#1b1438', 0.92);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#9ad0ff', 0.72);
  rimLight.position.set(-28, 22, -32);
  scene.add(rimLight);

  // Build deep-space scene components
  const skyDome = createGalaxySkyDome(initialMood);
  scene.add(skyDome.mesh);

  const starfield = createStarfieldAndDust();
  scene.add(starfield);

  const constellations = createConstellations();
  scene.add(constellations.group);

  const interactables = [];
  const sunObj = buildSun(interactables);
  scene.add(sunObj.sunGroup);

  const solarSystem = buildSolarSystemPlanets(interactables);
  scene.add(solarSystem.group);

  const asteroidBelt = buildAsteroidBelt();
  scene.add(asteroidBelt.mesh);

  const meteorShower = createMeteorShower();
  scene.add(meteorShower.group);

  const pulseWaves = createPulseWaves();
  pulseWaves.forEach((w) => scene.add(w.mesh));

  const audio = createAudioEngine();

  // Application state
  const state = {
    playing: true,
    exploded: false,
    explodeFactor: 0,
    speed: 1.0,
    moodKey: 'twilight',
    activeView: 'overview',
    tourActive: false,
    tourTimer: 0,
    selectedId: null,
    activeCard: null,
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

  function triggerOrbitWave(mode = 'all') {
    state.orbitWave.active = true;
    state.orbitWave.mode = mode;
    state.orbitWave.age = 0;
    state.orbitWave.duration = mode === 'all' ? 2.2 : 1.55;
  }

  function getBodyWorldPosition(id, out) {
    if (id === 'sun') {
      return out.set(0, 0, 0);
    }
    const found = solarSystem.planets.find((p) => p.def.id === id);
    if (found) return out.copy(found.root.position);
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

    if (state.activeCard) {
      if (isNarrow) {
        if (factsCell) factsCell.hidden = true;
        if (factsRowMobile) factsRowMobile.hidden = false;
      } else {
        if (factsCell) factsCell.hidden = false;
        if (factsRowMobile) factsRowMobile.hidden = true;
      }
    } else {
      if (factsCell) factsCell.hidden = true;
      if (factsRowMobile) factsRowMobile.hidden = true;
    }

    const sideW = factsCell && !factsCell.hidden ? 276 : 0;
    const mobileStripH = factsRowMobile && !factsRowMobile.hidden ? Math.ceil(factsRowMobile.getBoundingClientRect().height) : 0;
    const headerH = headerEl ? Math.ceil(headerEl.getBoundingClientRect().height) : 49;
    const footerH = (footerEl ? Math.ceil(footerEl.getBoundingClientRect().height) : 49) + mobileStripH;
    const { width, height } = computeCanvasSize(window.innerWidth, window.innerHeight, headerH, footerH, sideW);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    canvas.width = Math.floor(width * renderer.getPixelRatio());
    canvas.height = Math.floor(height * renderer.getPixelRatio());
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

  function updateNavStyles() {
    Object.entries(viewButtons).forEach(([key, el]) => {
      if (!el) return;
      const active = !state.tourActive && !state.selectedId && state.activeView === key;
      el.setAttribute('aria-pressed', String(active));
      paintSvgButton(
        el,
        active ? ACTIVE_GOLD.fill : IDLE_BTN.fill,
        active ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke,
        active ? ACTIVE_GOLD.text : IDLE_BTN.text
      );
    });
    if (btnTour) {
      btnTour.setAttribute('aria-pressed', String(state.tourActive));
      paintSvgButton(
        btnTour,
        state.tourActive ? ACTIVE_TOUR.fill : IDLE_TOUR.fill,
        state.tourActive ? ACTIVE_TOUR.stroke : IDLE_TOUR.stroke,
        state.tourActive ? ACTIVE_TOUR.text : IDLE_TOUR.text,
        state.tourActive ? '■ Stop Tour' : '▶ Tour'
      );
    }
    Object.entries(moodButtons).forEach(([key, el]) => {
      if (!el) return;
      const active = state.moodKey === key;
      el.setAttribute('aria-pressed', String(active));
      const st = active ? MOOD_ACCENTS[key] : IDLE_BTN;
      paintSvgButton(el, st.fill, st.stroke, st.text);
    });
    document.body.setAttribute('data-tour', String(state.tourActive));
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
      factEls.status.textContent =
        statusLabel ||
        (state.tourActive ? `AUTO TOUR · ${TOUR_DWELL_SECONDS.toFixed(1)}S PER WORLD` : 'TRACKING LIVE · DRAG TO ORBIT');
    }
    if (factEls.mTitle) factEls.mTitle.textContent = card.name;
    if (factEls.mStats) factEls.mStats.textContent = `${card.facts.distance} · ${card.facts.diameter}`;
    if (factEls.mNote) factEls.mNote.textContent = card.facts.note;
  }

  function flyToPreset(key, showCard = true) {
    const preset = CAMERA_PRESETS[key];
    if (!preset) return;
    state.tourActive = false;
    state.selectedId = null;
    state.hasTrackedPos = false;
    state.activeView = key;
    document.body.setAttribute('data-view', key);
    document.body.setAttribute('data-selected', 'None');

    const viewCard = VIEW_CARDS[key];
    if (showCard && viewCard) {
      state.activeCard = viewCard;
      const hint =
        key === 'overview'
          ? 'GRAND OVERVIEW · ALL 8 PLANETS'
          : key === 'inner'
            ? 'INNER ZONE · 4 ROCKY WORLDS'
            : 'OUTER ZONE · BELT & 4 GIANTS';
      updateFactsCard(viewCard, hint);
      if (readoutEl) readoutEl.textContent = `${viewCard.name} · ${viewCard.summary}`;
    } else {
      state.activeCard = null;
      if (readoutEl) readoutEl.textContent = `${preset.label} view · Click any planet or the Sun`;
    }

    updateNavStyles();
    syncViewportSize();

    const p0 = camera.position.toArray();
    const p2 = preset.position;
    const ctrl = [
      (p0[0] + p2[0]) * 0.5,
      Math.max(p0[1], p2[1]) * 0.5 + preset.arcLift,
      (p0[2] + p2[2]) * 0.5,
    ];
    state.camAnim = {
      type: 'preset',
      p0,
      ctrl,
      p2,
      startTarget: controls.target.toArray(),
      endTarget: preset.target,
      duration: preset.duration,
      fovBoost: preset.fovBoost + 2.5,
      elapsed: 0,
    };

    // Distinct dramatic 3D animation burst tailored to Overview / Inner / Outer!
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
    const endPos = [
      targetWorld.x + offset[0],
      targetWorld.y + offset[1],
      targetWorld.z + offset[2],
    ];
    const ctrl = [
      (p0[0] + endPos[0]) * 0.5,
      Math.max(p0[1], endPos[1]) * 0.5 + (state.tourActive ? 7.2 : 4.5),
      (p0[2] + endPos[2]) * 0.5,
    ];
    state.camAnim = {
      type: 'focus',
      bodyId,
      offset,
      p0,
      ctrl,
      startTarget: controls.target.toArray(),
      duration: state.tourActive ? 1.35 : 1.15,
      fovBoost: state.tourActive ? 11.5 : 7.0,
      elapsed: 0,
    };

    // Celebratory arrival animations on every planet jump & tour hop
    triggerPulse(targetWorld, body.accent, '#7ec8ff');
    state.solarSurge = bodyId === 'sun' ? 1.35 : 0.45;
    state.warpFactor = state.tourActive ? 1.0 : 0.55;
    state.constellationPulse = Math.max(state.constellationPulse, 0.55);
    if (state.tourActive) triggerMeteorBurst();
    audio.chime(523.25 + (bodyId === 'sun' ? 0 : PLANET_DEFS.findIndex((p) => p.id === bodyId) * 55));
  }

  function clearFocus(keepCamera = false, showOverviewCard = false) {
    state.tourActive = false;
    state.selectedId = null;
    state.activeCard = null;
    state.hasTrackedPos = false;
    document.body.setAttribute('data-selected', 'None');
    if (readoutEl) readoutEl.textContent = 'Click any planet or the Sun to explore';
    updateNavStyles();
    syncViewportSize();
    if (!keepCamera) flyToPreset('overview', showOverviewCard);
  }

  // Hover glows for all SVG controls
  Object.entries(viewButtons).forEach(([key, el]) => {
    attachHoverGlow(el, () => !state.tourActive && !state.selectedId && state.activeView === key, IDLE_BTN, HOVER_BTN);
  });
  Object.entries(moodButtons).forEach(([key, el]) => {
    attachHoverGlow(el, () => state.moodKey === key, IDLE_BTN, HOVER_BTN);
  });
  attachHoverGlow(btnTour, () => state.tourActive, IDLE_TOUR, HOVER_BTN);
  attachHoverGlow(btnReset, () => false, { fill: '#17142b', stroke: '#6c588e', text: '#e2d2ff' }, { fill: '#261f47', stroke: '#9f82d0', text: '#fff2ff' });
  attachHoverGlow(btnPlay, () => state.playing, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnExplode, () => state.exploded, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnSpeedDown, () => false, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnSpeedUp, () => false, IDLE_BTN, HOVER_BTN);
  attachHoverGlow(btnSound, () => btnSound?.getAttribute('aria-pressed') === 'true', IDLE_BTN, HOVER_BTN);
  [btnFactPrev, btnFactNext, btnMPrev, btnMNext].forEach((b) => attachHoverGlow(b, () => false, IDLE_BTN, HOVER_BTN));
  [btnFactClose, btnMClose].forEach((b) => attachHoverGlow(b, () => false, { fill: '#17142b', stroke: '#6c588e', text: '#e2d2ff' }, { fill: '#261f47', stroke: '#9f82d0', text: '#fff2ff' }));

  // Cancel camera glide / auto-pilot tour when user manually drags or scrolls
  controls.addEventListener('start', () => {
    if (state.camAnim) {
      state.camAnim = null;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    }
    if (state.tourActive) {
      state.tourActive = false;
      updateNavStyles();
      if (state.selectedId) updateFactsCard(getBodyById(state.selectedId));
    }
  });

  // Wire UI buttons
  Object.entries(viewButtons).forEach(([key, el]) => {
    el?.addEventListener('click', (e) => {
      e.preventDefault();
      flyToPreset(key);
    });
  });

  btnTour?.addEventListener('click', (e) => {
    e.preventDefault();
    if (state.tourActive) {
      state.tourActive = false;
      updateNavStyles();
      if (state.selectedId) updateFactsCard(getBodyById(state.selectedId));
    } else {
      state.tourActive = true;
      triggerMeteorBurst();
      const startId = state.selectedId ? getAdjacentBodyId(state.selectedId, 1) : 'sun';
      focusBody(startId);
    }
  });

  btnReset?.addEventListener('click', (e) => {
    e.preventDefault();
    state.speed = 1.0;
    state.exploded = false;
    state.playing = true;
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
  });

  btnPlay?.addEventListener('click', (e) => {
    e.preventDefault();
    state.playing = !state.playing;
    btnPlay.setAttribute('aria-pressed', String(state.playing));
    btnPlay.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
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
  });

  btnExplode?.addEventListener('click', (e) => {
    e.preventDefault();
    state.exploded = !state.exploded;
    btnExplode.setAttribute('aria-pressed', String(state.exploded));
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
  });

  Object.entries(moodButtons).forEach(([key, el]) => {
    el?.addEventListener('click', (e) => {
      e.preventDefault();
      state.moodKey = key;
      document.body.setAttribute('data-mood', key);
      updateNavStyles();
      state.constellationPulse = 1.2;
      state.solarSurge = 0.7;
      state.warpFactor = 0.45;
      const moodTint = MOOD_ACCENTS[key]?.stroke || '#b388ff';
      triggerPulse(_vec3.set(0, 0, 0), moodTint, '#ffe2a8');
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
  btnSpeedDown?.addEventListener('click', (e) => {
    e.preventDefault();
    setSpeed(state.speed - 0.2);
  });
  btnSpeedUp?.addEventListener('click', (e) => {
    e.preventDefault();
    setSpeed(state.speed + 0.2);
  });

  btnSound?.addEventListener('click', (e) => {
    e.preventDefault();
    const on = audio.toggle();
    btnSound.setAttribute('aria-pressed', String(on));
    btnSound.setAttribute('aria-label', on ? 'Sound On' : 'Sound Off');
    paintSvgButton(
      btnSound,
      on ? ACTIVE_GOLD.fill : IDLE_BTN.fill,
      on ? ACTIVE_GOLD.stroke : IDLE_BTN.stroke,
      on ? ACTIVE_GOLD.text : IDLE_BTN.text,
      on ? 'Sound On' : 'Sound Off'
    );
    if (on) audio.chime(523.25);
  });

  const handlePrev = (e) => {
    e.preventDefault();
    focusBody(state.selectedId ? getAdjacentBodyId(state.selectedId, -1) : 'neptune');
  };
  const handleNext = (e) => {
    e.preventDefault();
    focusBody(state.selectedId ? getAdjacentBodyId(state.selectedId, 1) : 'sun');
  };
  const handleClose = (e) => {
    e.preventDefault();
    clearFocus(true);
  };
  btnFactPrev?.addEventListener('click', handlePrev);
  btnMPrev?.addEventListener('click', handlePrev);
  btnFactNext?.addEventListener('click', handleNext);
  btnMNext?.addEventListener('click', handleNext);
  btnFactClose?.addEventListener('click', handleClose);
  btnMClose?.addEventListener('click', handleClose);

  // Raycast clicking on any planet or the Sun to fly to & track it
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
    const k = 3.2;
    const alpha = 1 - Math.exp(-k * dt);
    skyDome.material.uniforms.uTopColor.value.lerp(_color.set(mood.skyTop), alpha);
    skyDome.material.uniforms.uMidColor.value.lerp(_color.set(mood.skyMid), alpha);
    skyDome.material.uniforms.uHorizonColor.value.lerp(_color.set(mood.skyHorizon), alpha);
    skyDome.material.uniforms.uNebulaA.value.lerp(_color.set(mood.nebulaA), alpha);
    skyDome.material.uniforms.uNebulaB.value.lerp(_color.set(mood.nebulaB), alpha);
    skyDome.material.uniforms.uDustTint.value.lerp(_color.set(mood.dustTint), alpha);
    skyDome.material.uniforms.uStarOpacity.value = damp(skyDome.material.uniforms.uStarOpacity.value, mood.starOpacity, k, dt);
    scene.background.lerp(_color.set(mood.skyTop), alpha);
  }

  let elapsedTotal = 0;

  function updateScene(dt) {
    elapsedTotal += dt;
    const simDt = state.playing ? dt * state.speed : 0;
    state.simTime += simDt;
    const t = state.simTime;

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

    // Sky, warp-boosted drifting starfield & glowing constellations
    skyDome.material.uniforms.uTime.value = elapsedTotal;
    state.starYawOffset += dt * (0.008 + state.warpFactor * 0.24);
    starfield.rotation.y = state.starYawOffset;
    starfield.material.opacity = 0.92 + state.warpFactor * 0.08;
    constellations.group.rotation.y = elapsedTotal * 0.003;
    constellations.lineMat.opacity = 0.26 + state.constellationPulse * 0.44 + Math.sin(elapsedTotal * 1.4) * 0.04;

    // Animated Sun + pulsing corona + erupting plasma prominence flares + solar surge
    sunObj.sunUniforms.uTime.value = elapsedTotal;
    sunObj.coronaUniforms.uTime.value = elapsedTotal;
    sunObj.glowSprite.scale.setScalar(SUN_DATA.size * (6.2 + Math.sin(elapsedTotal * 1.8) * 0.25 + state.solarSurge * 1.8));
    sunObj.flares.forEach((f) => {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTotal * f.speed + f.phase);
      const sBoost = 1 + state.solarSurge * 0.42;
      f.mesh.scale.set((0.82 + pulse * 0.44) * sBoost, (0.78 + pulse * 0.52) * sBoost, 1.0);
      f.mat.opacity = Math.min(0.95, 0.22 + pulse * 0.52 + state.solarSurge * 0.28);
      f.pivot.rotation.y += simDt * 0.04;
    });

    // All 8 Solar System planets, moons, clouds, night city lights, and comet orbit trails
    solarSystem.planets.forEach((p, idx) => {
      const [px, py, pz] = computeOrbitPosition(p.def, t, state.explodeFactor);
      p.root.position.set(px, py, pz);
      p.mesh.rotation.y = t * p.def.spinSpeed;
      if (p.cloudMesh) p.cloudMesh.rotation.y = t * (p.def.spinSpeed * 1.24);
      if (p.cityMat) {
        // Point toward Sun at (0,0,0) from Earth world position
        _vec3c.set(-px, -py, -pz).normalize();
        p.cityMat.uniforms.uSunDir.value.copy(_vec3c);
      }

      const waveGlow = state.orbitWave.active ? computeOrbitWaveGlow(idx, state.orbitWave.age, state.orbitWave.mode) : 0;
      const isSelected = state.selectedId === p.def.id;
      const targetEmissive = (isSelected ? 0.24 : 0.08) + waveGlow * 0.42;
      p.bodyMat.emissiveIntensity = damp(p.bodyMat.emissiveIntensity, targetEmissive, 8, dt);
      const targetHaloOpacity = isSelected ? 0.24 + Math.sin(elapsedTotal * 2.8) * 0.06 : waveGlow * 0.46;
      p.selectHalo.material.opacity = damp(p.selectHalo.material.opacity, targetHaloOpacity, 8, dt);

      // Update fading comet-like orbit trail behind planet
      const tPos = p.trailGeo.attributes.position.array;
      const trailSpan = Math.min(2.6, 0.9 / Math.max(0.12, p.def.speed));
      for (let s = 0; s < TRAIL_SEGMENTS; s += 1) {
        const backTime = t - (s / (TRAIL_SEGMENTS - 1)) * trailSpan;
        const [tx, ty, tz] = computeOrbitPosition(p.def, backTime, state.explodeFactor);
        tPos[s * 3] = tx;
        tPos[s * 3 + 1] = ty;
        tPos[s * 3 + 2] = tz;
      }
      p.trailGeo.attributes.position.needsUpdate = true;
      p.trailLine.material.opacity = Math.min(1.0, 0.62 + waveGlow * 0.36);

      // Scale circular guide softly when expanded + flash bright during orbit wave ripple
      const guideScale = 1 + state.explodeFactor * 0.34;
      solarSystem.orbitGuides[idx].line.scale.set(guideScale, guideScale, guideScale);
      p.guideMat.opacity = Math.min(0.95, (isSelected ? 0.42 : 0.16 * (1 - state.explodeFactor * 0.3)) + waveGlow * 0.68);

      // Orbiting moons
      p.moons.forEach((m) => {
        const ma = t * m.speed + m.phase;
        m.mesh.position.set(Math.cos(ma) * m.dist, Math.sin(ma * 1.4) * 0.14, Math.sin(ma) * m.dist);
      });
    });

    // Tumbling rocky Asteroid Belt between Mars and Jupiter (with soft glow pulse on Outer/Expand)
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

    // Expanding shockwave pulse rings (XY only so ring stays razor-thin)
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

    // Shooting star streaks
    meteorShower.meteors.forEach((m) => {
      if (state.showerBurstTimer > 0 && m.burstAge < 2.1) {
        m.burstAge += dt;
        if (m.burstAge >= 0) {
          const p = m.burstAge / 1.85;
          if (p <= 1) {
            m.mesh.position.set(m.startX + p * 185, m.y - p * 44, m.z);
            m.mat.opacity = Math.sin(p * Math.PI) * 0.9;
          } else {
            m.mat.opacity = 0;
          }
        }
      } else {
        const localT = (elapsedTotal + m.delay) % m.cycle;
        if (localT < 1.45) {
          const p = localT / 1.45;
          m.mesh.position.set(m.startX + p * 170, m.y - p * 38, m.z);
          m.mat.opacity = Math.sin(p * Math.PI) * 0.45;
        } else {
          m.mat.opacity = 0;
        }
      }
    });

    // Auto-pilot cinematic tour timer
    if (state.tourActive && !state.camAnim) {
      state.tourTimer += dt;
      if (state.tourTimer >= TOUR_DWELL_SECONDS) {
        focusBody(getAdjacentBodyId(state.selectedId, 1));
      }
    }

    // Smooth curved Bezier camera flights OR live orbit tracking delta
    if (state.camAnim) {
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
    } else if (state.selectedId && state.hasTrackedPos) {
      // Carry camera + target smoothly with the orbiting planet so user can orbit freely around it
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
