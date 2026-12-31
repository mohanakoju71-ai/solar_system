import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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

// Pre-allocated scratch math objects (zero GC inside animation loop)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _vec3c = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _colorTarget = new THREE.Color();
const _pointer = new THREE.Vector2();

/**
 * Detect software WebGL rasterizers (SwiftShader, llvmpipe, etc.) from GPU renderer string.
 * Used strictly for rendering cost / frame pacing — never alters scene content or UI.
 */
function detectSoftwareWebGL() {
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const rendererString = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererString);
}

/**
 * Procedural CanvasTexture generators (100% self-contained, zero external fetches).
 */
function makeCompassDialTextures(maxAnisotropy) {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  const cx = size / 2;
  const cy = size / 2;

  // Base travertine stone radial gradient
  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  grad.addColorStop(0, '#cfc5b4');
  grad.addColorStop(0.55, '#b8ae9c');
  grad.addColorStop(0.88, '#968d7f');
  grad.addColorStop(1, '#716b63');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, size, size);

  // Subtle concentric marble grain
  const rng = createSeededRng(104729);
  for (let i = 0; i < 650; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = rng() * size * 0.49;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    const w = 18 + rng() * 65;
    const h = 2 + rng() * 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + Math.PI * 0.5 + (rng() - 0.5) * 0.4);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,250,240,0.06)' : 'rgba(60,52,44,0.07)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // Concentric inlaid brass rings
  const ringRadii = [110, 195, 290, 390, 442, 476];
  ringRadii.forEach((r, idx) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = idx === 3 || idx === 5 ? 9 : 4;
    ctx.strokeStyle = idx % 2 === 0 ? '#c99b49' : '#63533b';
    ctx.stroke();

    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI * 2);
    bctx.lineWidth = idx === 3 || idx === 5 ? 10 : 5;
    bctx.strokeStyle = '#d4d4d4';
    bctx.stroke();
  });

  // 72 degree tick marks & 12 cardinal rays
  for (let i = 0; i < 72; i += 1) {
    const ang = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = major ? 195 : 405;
    const r1 = major ? 476 : 438;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    ctx.lineWidth = major ? 5 : 2;
    ctx.strokeStyle = major ? '#d4a755' : 'rgba(198,154,78,0.65)';
    ctx.stroke();

    bctx.beginPath();
    bctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    bctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
    bctx.lineWidth = major ? 6 : 2;
    bctx.strokeStyle = '#404040';
    bctx.stroke();
  }

  // 8-point celestial star motif
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const ang = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 182 : 68;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(204, 158, 72, 0.32)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#d1a453';
  ctx.stroke();

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return { colorMap, bumpMap };
}

function makeBrushedMetalBump(maxAnisotropy) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const rng = createSeededRng(88211);
  for (let y = 0; y < size; y += 1) {
    const v = Math.floor(105 + rng() * 48);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makePlanetTexture(palette, style, maxAnisotropy) {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = createSeededRng(style.length * 9137 + palette[0].charCodeAt(1));

  if (style === 'banded') {
    const bands = 22;
    for (let i = 0; i < bands; i += 1) {
      const y = (i / bands) * h;
      const bh = h / bands + 2;
      ctx.fillStyle = palette[i % palette.length];
      ctx.fillRect(0, y, w, bh);
    }
    for (let i = 0; i < 65; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,218,0.16)' : 'rgba(92,58,32,0.18)';
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 24 + rng() * 90, 4 + rng() * 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'ocean') {
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 38; i += 1) {
      ctx.fillStyle = palette[i % 2 === 0 ? 1 : 2];
      ctx.globalAlpha = 0.68;
      ctx.beginPath();
      ctx.ellipse(rng() * w, 24 + rng() * (h - 48), 16 + rng() * 52, 8 + rng() * 26, (rng() - 0.5) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#e7f7f5';
    for (let i = 0; i < 28; i += 1) {
      ctx.beginPath();
      ctx.ellipse(rng() * w, rng() * h, 22 + rng() * 68, 3 + rng() * 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? palette[1] : palette[2];
      ctx.globalAlpha = 0.25 + rng() * 0.3;
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, 4 + rng() * 22, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeRingBandTexture(maxAnisotropy) {
  const w = 256;
  const h = 32;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const rng = createSeededRng(4207);
  for (let x = 0; x < w; x += 1) {
    const t = x / w;
    const edgeFade = Math.sin(t * Math.PI);
    const gap = Math.abs(t - 0.54) < 0.045 ? 0.08 : 1.0;
    const band = 0.55 + 0.45 * Math.sin(t * 48 + rng() * 0.4);
    const alpha = Math.max(0, Math.min(1, edgeFade * gap * band * 0.92));
    const r = Math.floor(218 + 30 * Math.sin(t * 14));
    const g = Math.floor(194 + 28 * Math.sin(t * 10));
    const b = Math.floor(150 + 40 * Math.cos(t * 18));
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.fillRect(x, 0, 1, h);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeRadialGlowTexture(innerHex, outerHex) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerHex);
  grad.addColorStop(0.28, outerHex);
  grad.addColorStop(0.65, 'rgba(255,180,90,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeContactShadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(10, 14, 24, 0.55)');
  grad.addColorStop(0.55, 'rgba(10, 14, 24, 0.22)');
  grad.addColorStop(1, 'rgba(10, 14, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Custom GLSL Sky Dome with atmospheric scattering, drifting nebula/clouds, sun disc, and twinkling stars.
 */
function createSkyDome(mood) {
  const geo = new THREE.SphereGeometry(180, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uTopColor: { value: new THREE.Color(mood.skyTop) },
      uMidColor: { value: new THREE.Color(mood.skyMid) },
      uHorizonColor: { value: new THREE.Color(mood.skyHorizon) },
      uSunColor: { value: new THREE.Color(mood.sunColor) },
      uSunDir: { value: new THREE.Vector3(...mood.sunDir).normalize() },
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
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uStarOpacity;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
        float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
        float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.25, 1.0);

        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.85, h));

        // Subtle atmospheric horizon glow toward sun
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 5.0) * 0.32;
        col += uSunColor * smoothstep(0.996, 0.9994, sunDot) * 1.45;
        col += uSunColor * pow(sunDot, 48.0) * 0.45;

        // High drifting wispy clouds/aurora bands
        if (dir.y > 0.02) {
          vec2 uv = dir.xz / (dir.y + 0.26);
          float wisp = fbm(uv * 1.35 + vec2(uTime * 0.014, -uTime * 0.008));
          float wispMask = smoothstep(0.46, 0.82, wisp) * smoothstep(0.02, 0.25, dir.y) * smoothstep(0.95, 0.35, dir.y);
          vec3 wispCol = mix(uMidColor * 1.25, uSunColor, pow(sunDot, 2.5) * 0.65);
          col = mix(col, wispCol, wispMask * 0.28);
        }

        // Twinkling starfield
        if (dir.y > -0.05 && uStarOpacity > 0.01) {
          vec3 cell = floor(dir * 165.0);
          float s = hash(cell);
          float star = smoothstep(0.992, 0.9995, s);
          float twinkle = 0.62 + 0.38 * sin(uTime * (2.0 + fract(s * 97.3) * 3.0) + s * 40.0);
          float altFade = smoothstep(-0.04, 0.22, dir.y);
          vec3 starTint = mix(vec3(1.0, 0.92, 0.78), vec3(0.78, 0.9, 1.0), fract(s * 31.7));
          col += starTint * star * twinkle * altFade * uStarOpacity * 1.45;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), material: mat };
}

/**
 * Animated Cloud Sea plane far beneath the floating island.
 */
function createCloudSea(mood) {
  const geo = new THREE.PlaneGeometry(340, 340, 72, 72);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uLitColor: { value: new THREE.Color(mood.cloudColor) },
      uShadowColor: { value: new THREE.Color(mood.cloudShadow) },
      uSunDir: { value: new THREE.Vector3(...mood.sunDir).normalize() },
      uFogColor: { value: new THREE.Color(mood.fogColor) },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vCrest;
      void main() {
        vec3 pos = position;
        float w1 = sin(pos.x * 0.065 + uTime * 0.22) * cos(pos.z * 0.055 + uTime * 0.16);
        float w2 = sin((pos.x + pos.z) * 0.11 - uTime * 0.28) * 0.52;
        float w3 = cos(pos.x * 0.19 - pos.z * 0.15 + uTime * 0.34) * 0.26;
        float wave = w1 + w2 + w3;
        pos.y += wave * 1.55;
        vCrest = clamp(wave * 0.42 + 0.54, 0.0, 1.0);
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uLitColor;
      uniform vec3 uShadowColor;
      uniform vec3 uFogColor;
      varying vec3 vWorldPos;
      varying float vCrest;
      void main() {
        float dist = length(vWorldPos.xz);
        float ridge = smoothstep(0.24, 0.86, vCrest);
        vec3 col = mix(uShadowColor, uLitColor, ridge);
        col += vec3(0.08, 0.05, 0.04) * pow(ridge, 3.0);
        float fogFade = smoothstep(26.0, 118.0, dist);
        col = mix(col, uFogColor, fogFade);
        float alpha = (1.0 - smoothstep(105.0, 165.0, dist)) * 0.96;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -8.8;
  return { mesh, material: mat };
}

/**
 * Radiant animated solar core shader (plasma convection + limb glow).
 */
function createSolarCore() {
  const group = new THREE.Group();
  const coreGeo = new THREE.SphereGeometry(0.95, 36, 28);
  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vPos = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        float n1 = sin(vPos.x * 5.2 + uTime * 1.4) * sin(vPos.y * 4.8 - uTime * 1.1) * sin(vPos.z * 5.5 + uTime * 0.9);
        float n2 = cos(vPos.x * 9.0 - uTime * 2.1 + vPos.z * 7.2) * 0.5;
        float heat = clamp(0.55 + (n1 + n2) * 0.35, 0.0, 1.0);
        float rim = 1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0);
        vec3 deepAmber = vec3(0.95, 0.38, 0.08);
        vec3 brightGold = vec3(1.0, 0.85, 0.42);
        vec3 whiteHot = vec3(1.0, 0.98, 0.86);
        vec3 col = mix(deepAmber, brightGold, heat);
        col = mix(col, whiteHot, pow(rim, 1.8) * 0.65 + smoothstep(0.75, 1.0, heat) * 0.5);
        gl_FragColor = vec4(col * 1.18, 1.0);
      }
    `,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.userData = {
    bodyId: 'sol-core',
    name: 'Sun',
    summary: 'Radiant Star · Center of the Solar System',
  };
  group.add(coreMesh);

  // Outer translucent corona shell
  const coronaMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.4);
        float pulse = 0.88 + 0.12 * sin(uTime * 2.6);
        vec3 col = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.92, 0.65), fres);
        gl_FragColor = vec4(col, fres * 0.62 * pulse);
      }
    `,
  });
  const coronaMesh = new THREE.Mesh(new THREE.SphereGeometry(1.26, 28, 22), coronaMat);
  group.add(coronaMesh);

  // Soft additive glow sprite
  const glowTex = makeRadialGlowTexture('rgba(255,244,205,0.92)', 'rgba(255,168,72,0.48)');
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.72,
    })
  );
  sprite.scale.set(4.8, 4.8, 1);
  group.add(sprite);

  return { group, coreMesh, coreMat, coronaMat, sprite };
}

/**
 * Builds the composite sculpted floating observatory island & colonnade.
 */
function buildSanctuaryIsland(materials, dialTextures, shadowTex, isSoftwareGl) {
  const island = new THREE.Group();

  // Tapered rocky underside (LatheGeometry with sculpted organic ripples)
  const rockPts = [
    new THREE.Vector2(0.0, -7.2),
    new THREE.Vector2(1.1, -6.2),
    new THREE.Vector2(2.4, -4.4),
    new THREE.Vector2(4.2, -2.9),
    new THREE.Vector2(6.5, -1.6),
    new THREE.Vector2(7.7, -0.55),
    new THREE.Vector2(7.85, 0.0),
    new THREE.Vector2(0.0, 0.0),
  ];
  const rockGeo = new THREE.LatheGeometry(rockPts, 28);
  const pos = rockGeo.attributes.position;
  const rng = createSeededRng(7711);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y < -0.2 && y > -7.0) {
      const n = (Math.sin(pos.getX(i) * 1.15) * Math.cos(pos.getZ(i) * 1.05)) * 0.42 + (rng() - 0.5) * 0.25;
      const radialScale = 1 + n * 0.14;
      pos.setX(i, pos.getX(i) * radialScale);
      pos.setZ(i, pos.getZ(i) * radialScale);
    }
  }
  rockGeo.computeVertexNormals();
  const rockMesh = new THREE.Mesh(rockGeo, materials.basalt);
  rockMesh.receiveShadow = !isSoftwareGl;
  island.add(rockMesh);

  // Sculpted lower stone torus trim band around island rim
  const rimTrim = new THREE.Mesh(new THREE.TorusGeometry(7.65, 0.28, 12, 64), materials.brass);
  rimTrim.rotation.x = Math.PI / 2;
  rimTrim.position.y = -0.15;
  island.add(rimTrim);

  // Main stepped stone terrace
  const lowerDeck = new THREE.Mesh(new THREE.CylinderGeometry(7.55, 7.82, 0.36, 48), materials.travertine);
  lowerDeck.position.y = 0.18;
  lowerDeck.receiveShadow = !isSoftwareGl;
  island.add(lowerDeck);

  // Engraved zodiac/compass dial plate (offset >= 0.02 on Y to prevent Z-fighting)
  const dialMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: dialTextures.colorMap,
    bumpMap: dialTextures.bumpMap,
    bumpScale: 0.045,
    roughness: 0.62,
    metalness: 0.16,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dialDisc = new THREE.Mesh(new THREE.CircleGeometry(7.25, 64), dialMat);
  dialDisc.rotation.x = -Math.PI / 2;
  dialDisc.position.y = 0.38;
  dialDisc.receiveShadow = !isSoftwareGl;
  island.add(dialDisc);

  // Inner stepped brass & obsidian dais supporting the orrery
  const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.95, 0.32, 32), materials.obsidian);
  dais1.position.y = 0.54;
  dais1.receiveShadow = !isSoftwareGl;
  dais1.castShadow = !isSoftwareGl;
  island.add(dais1);

  const daisRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.09, 10, 48), materials.brass);
  daisRing.rotation.x = Math.PI / 2;
  daisRing.position.y = 0.7;
  island.add(daisRing);

  const pedestal = new THREE.Mesh(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0),
        new THREE.Vector2(1.45, 0),
        new THREE.Vector2(1.15, 0.35),
        new THREE.Vector2(0.68, 0.9),
        new THREE.Vector2(0.55, 1.55),
        new THREE.Vector2(0.95, 1.85),
        new THREE.Vector2(0.0, 1.85),
      ],
      28
    ),
    materials.brass
  );
  pedestal.position.y = 0.68;
  pedestal.castShadow = !isSoftwareGl;
  island.add(pedestal);

  // Contact shadow disc directly beneath the pedestal dais
  const contactDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.45, 32),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  contactDisc.rotation.x = -Math.PI / 2;
  contactDisc.position.y = 0.395;
  island.add(contactDisc);

  // 6 composite stone sanctuary pillars with brass capitals & lantern sconces
  const pillarCount = 6;
  const pillarRadius = 6.35;
  const colGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.65, 12);
  const plinthGeo = new THREE.BoxGeometry(0.92, 0.36, 0.92);
  const capGeo = new THREE.BoxGeometry(0.84, 0.24, 0.84);
  const finialGeo = new THREE.OctahedronGeometry(0.2, 0);
  const lampGeo = new THREE.SphereGeometry(0.14, 12, 10);

  const lanterns = [];
  for (let i = 0; i < pillarCount; i += 1) {
    const ang = (i / pillarCount) * Math.PI * 2 + Math.PI / 6;
    const pGroup = new THREE.Group();
    pGroup.position.set(Math.cos(ang) * pillarRadius, 0.36, Math.sin(ang) * pillarRadius);
    pGroup.rotation.y = -ang;

    const plinth = new THREE.Mesh(plinthGeo, materials.basalt);
    plinth.position.y = 0.18;
    plinth.castShadow = !isSoftwareGl;
    pGroup.add(plinth);

    const shaft = new THREE.Mesh(colGeo, materials.travertine);
    shaft.position.y = 2.18;
    shaft.castShadow = !isSoftwareGl;
    pGroup.add(shaft);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.05, 8, 16), materials.brass);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 3.82;
    pGroup.add(collar);

    const cap = new THREE.Mesh(capGeo, materials.travertine);
    cap.position.y = 4.12;
    cap.castShadow = !isSoftwareGl;
    pGroup.add(cap);

    const finial = new THREE.Mesh(finialGeo, materials.brass);
    finial.position.y = 4.46;
    pGroup.add(finial);

    // Warm sanctuary beacon lantern hung on inward bracket
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.06), materials.bluedSteel);
    bracket.position.set(-0.48, 3.25, 0);
    pGroup.add(bracket);

    const lamp = new THREE.Mesh(lampGeo, materials.lanternGlow);
    lamp.position.set(-0.68, 3.05, 0);
    pGroup.add(lamp);
    lanterns.push(lamp);

    // Small contact shadow under each pillar
    const ps = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 16),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    ps.rotation.x = -Math.PI / 2;
    ps.position.y = 0.03;
    pGroup.add(ps);

    island.add(pGroup);
  }

  // Brass perimeter curved balustrade ring segments between pillars
  const rail = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.055, 8, 72), materials.brass);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = 1.15;
  island.add(rail);

  const stanchionGeo = new THREE.CylinderGeometry(0.045, 0.06, 0.78, 8);
  const stanchions = new THREE.InstancedMesh(stanchionGeo, materials.bluedSteel, 24);
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    _dummy.position.set(Math.cos(a) * 7.2, 0.76, Math.sin(a) * 7.2);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    stanchions.setMatrixAt(i, _dummy.matrix);
  }
  stanchions.instanceMatrix.needsUpdate = true;
  stanchions.computeBoundingSphere();
  island.add(stanchions);

  // Overhead sweeping curved meridian dome arches bridging all 3 pillar pairs
  const archGeo = new THREE.TorusGeometry(6.35, 0.13, 12, 64, Math.PI);
  const archA = new THREE.Mesh(archGeo, materials.brass);
  archA.position.y = 4.42;
  archA.rotation.y = Math.PI / 6;
  island.add(archA);

  const archB = new THREE.Mesh(archGeo, materials.bluedSteel);
  archB.position.y = 4.42;
  archB.rotation.y = Math.PI / 6 + Math.PI / 3;
  island.add(archB);

  const archC = new THREE.Mesh(archGeo, materials.brass);
  archC.position.y = 4.42;
  archC.rotation.y = Math.PI / 6 + (2 * Math.PI) / 3;
  island.add(archC);

  // Crown oculus ring + finial spire tying the dome arches together
  const oculus = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.11, 10, 32), materials.goldAccent);
  oculus.rotation.x = Math.PI / 2;
  oculus.position.y = 10.68;
  island.add(oculus);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.4, 8), materials.brass);
  spire.position.y = 11.35;
  island.add(spire);

  return { group: island, lanterns };
}

/**
 * Builds the 4 concentric counter-rotating astrolabe gimbal rings with instanced degree ticks.
 */
function buildAstrolabeRings(materials) {
  const specs = [
    { radius: 1.82, tube: 0.08, mat: materials.brass, tiltX: 0.45, tiltZ: 0.25, speedY: 0.55, speedX: 0.18, ticks: 24 },
    { radius: 2.48, tube: 0.07, mat: materials.bluedSteel, tiltX: -0.52, tiltZ: 0.42, speedY: -0.34, speedX: 0.24, ticks: 32 },
    { radius: 3.16, tube: 0.062, mat: materials.brass, tiltX: 0.3, tiltZ: -0.58, speedY: 0.24, speedX: -0.14, ticks: 40 },
    { radius: 3.82, tube: 0.052, mat: materials.roseBrass, tiltX: -0.25, tiltZ: -0.32, speedY: -0.16, speedX: 0.1, ticks: 48 },
  ];

  const tickGeo = new THREE.BoxGeometry(0.05, 0.14, 0.05);
  const rings = specs.map((spec) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(spec.tiltX, 0, spec.tiltZ);

    const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, spec.tube, 12, 72), spec.mat);
    pivot.add(ringMesh);

    // Subtle secondary flange ring for machined depth
    const flange = new THREE.Mesh(
      new THREE.TorusGeometry(spec.radius - spec.tube * 1.4, spec.tube * 0.38, 8, 64),
      materials.goldAccent
    );
    pivot.add(flange);

    // Instanced radial degree ticks
    const ticks = new THREE.InstancedMesh(tickGeo, materials.goldAccent, spec.ticks);
    for (let i = 0; i < spec.ticks; i += 1) {
      const a = (i / spec.ticks) * Math.PI * 2;
      _dummy.position.set(Math.cos(a) * spec.radius, Math.sin(a) * spec.radius, 0);
      _dummy.rotation.set(0, 0, a + Math.PI / 2);
      const scaleY = i % 6 === 0 ? 1.75 : 1.0;
      _dummy.scale.set(1, scaleY, 1);
      _dummy.updateMatrix();
      ticks.setMatrixAt(i, _dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    pivot.add(ticks);

    // Vernier diamond nodes on cardinal points
    const nodeGeo = new THREE.OctahedronGeometry(spec.tube * 1.85, 0);
    for (let c = 0; c < 4; c += 1) {
      const a = (c / 4) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, materials.goldAccent);
      node.position.set(Math.cos(a) * spec.radius, Math.sin(a) * spec.radius, 0);
      pivot.add(node);
    }

    return { pivot, spec };
  });

  return rings;
}

/**
 * Builds all 8 planets of the Solar System with procedural textures, atmospheres, rings, and moons.
 */
function buildPlanetsAndTracks(materials, maxAnisotropy) {
  const planets = [];
  const tracks = [];
  const interactables = [];

  const ringBandTex = makeRingBandTexture(maxAnisotropy);
  const mercuryTex = makePlanetTexture(['#8e887f', '#b2aba0', '#635e57'], 'rock', maxAnisotropy);
  const venusTex = makePlanetTexture(['#d8b37b', '#f2d9aa', '#b88d52'], 'banded', maxAnisotropy);
  const earthTex = makePlanetTexture(['#1f5fa8', '#3c8f5a', '#6eb878'], 'ocean', maxAnisotropy);
  const marsTex = makePlanetTexture(['#bf5736', '#de7a54', '#7e3622'], 'rock', maxAnisotropy);
  const jupiterTex = makePlanetTexture(['#c89c6f', '#ebd4b4', '#a86f47', '#d8b68c', '#8c5332'], 'banded', maxAnisotropy);
  const saturnTex = makePlanetTexture(['#d8be89', '#efe0b8', '#b89b68', '#e2cc9b'], 'banded', maxAnisotropy);
  const uranusTex = makePlanetTexture(['#7fd0da', '#b0edf2', '#5cb4bf'], 'banded', maxAnisotropy);
  const neptuneTex = makePlanetTexture(['#264eb8', '#4272df', '#193582'], 'banded', maxAnisotropy);

  PLANET_DEFS.forEach((def) => {
    // Slender tilted orbital track
    const track = new THREE.Mesh(
      new THREE.TorusGeometry(def.radius, 0.017, 6, 108),
      new THREE.MeshStandardMaterial({
        color: def.accent,
        metalness: 0.72,
        roughness: 0.35,
        transparent: true,
        opacity: 0.38,
      })
    );
    track.rotation.x = Math.PI / 2 - def.inclination;
    tracks.push(track);

    const group = new THREE.Group();
    const userData = { bodyId: def.id, name: def.name, summary: def.summary };

    let bodyTex = mercuryTex;
    let rough = 0.75;
    let metal = 0.08;
    if (def.id === 'venus') {
      bodyTex = venusTex;
      rough = 0.62;
    } else if (def.id === 'earth') {
      bodyTex = earthTex;
      rough = 0.42;
      metal = 0.1;
    } else if (def.id === 'mars') {
      bodyTex = marsTex;
      rough = 0.86;
    } else if (def.id === 'jupiter') {
      bodyTex = jupiterTex;
      rough = 0.54;
    } else if (def.id === 'saturn') {
      bodyTex = saturnTex;
      rough = 0.56;
    } else if (def.id === 'uranus') {
      bodyTex = uranusTex;
      rough = 0.44;
    } else if (def.id === 'neptune') {
      bodyTex = neptuneTex;
      rough = 0.4;
      metal = 0.12;
    }

    const body = new THREE.Mesh(
      new THREE.SphereGeometry(def.size, 28, 22),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: bodyTex,
        roughness: rough,
        metalness: metal,
      })
    );
    body.userData = userData;
    group.add(body);
    interactables.push(body);

    // Distinct planet details, atmospheres, rings, and moons
    if (def.id === 'earth') {
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(def.size * 1.14, 24, 18),
        new THREE.MeshBasicMaterial({
          color: '#7cd4ff',
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      group.add(atmo);

      const moonPivot = new THREE.Group();
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 14, 12),
        new THREE.MeshStandardMaterial({ color: '#cfd3da', roughness: 0.88, metalness: 0.04 })
      );
      moon.position.set(def.size * 1.95, 0.08, 0);
      moonPivot.add(moon);
      group.add(moonPivot);
      group.userData.spinChild = moonPivot;
    } else if (def.id === 'mars') {
      // Polar ice cap highlight
      const capGeo = new THREE.SphereGeometry(def.size * 0.42, 12, 8);
      capGeo.scale(1, 0.35, 1);
      const northCap = new THREE.Mesh(
        capGeo,
        new THREE.MeshStandardMaterial({ color: '#f2eee8', roughness: 0.85, metalness: 0.02 })
      );
      northCap.position.y = def.size * 0.9;
      group.add(northCap);
    } else if (def.id === 'jupiter') {
      // Great Red Spot band oval accent + Galilean moon (Europa)
      const spot = new THREE.Mesh(
        new THREE.SphereGeometry(def.size * 0.22, 14, 10),
        new THREE.MeshStandardMaterial({ color: '#c45b3e', roughness: 0.6, metalness: 0.05 })
      );
      spot.scale.set(1.4, 0.72, 0.35);
      spot.position.set(0, -def.size * 0.22, def.size * 0.93);
      group.add(spot);

      const europaPivot = new THREE.Group();
      const europa = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#e6ded0', roughness: 0.65, metalness: 0.06 })
      );
      europa.position.set(def.size * 1.65, 0.05, 0);
      europaPivot.add(europa);
      group.add(europaPivot);
      group.userData.spinChild = europaPivot;
    } else if (def.id === 'saturn') {
      const ringGeo = new THREE.RingGeometry(def.size * 1.38, def.size * 2.45, 64);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i += 1) {
        const px = posAttr.getX(i);
        const py = posAttr.getY(i);
        const r = Math.hypot(px, py);
        uvAttr.setXY(i, (r - def.size * 1.38) / (def.size * 1.07), 0.5);
      }
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          map: ringBandTex,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.94,
          depthWrite: false,
        })
      );
      ringMesh.rotation.x = Math.PI * 0.44;
      ringMesh.rotation.y = 0.28;
      group.add(ringMesh);

      const titanPivot = new THREE.Group();
      const titan = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#e8b96b', roughness: 0.65, metalness: 0.08 })
      );
      titan.position.set(def.size * 2.75, 0.08, 0);
      titanPivot.add(titan);
      group.add(titanPivot);
      group.userData.spinChild = titanPivot;
    } else if (def.id === 'uranus') {
      // Tilted slender cyan ice ring
      const uRing = new THREE.Mesh(
        new THREE.TorusGeometry(def.size * 1.65, 0.022, 8, 48),
        new THREE.MeshBasicMaterial({
          color: '#c2f2f7',
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
        })
      );
      uRing.rotation.x = Math.PI * 0.12;
      uRing.rotation.y = Math.PI * 0.4;
      group.add(uRing);
    } else if (def.id === 'neptune') {
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(def.size * 1.15, 22, 16),
        new THREE.MeshBasicMaterial({
          color: '#6ea2ff',
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      group.add(atmo);

      const tritonPivot = new THREE.Group();
      const triton = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 12, 10),
        new THREE.MeshStandardMaterial({ color: '#d0d7e6', roughness: 0.72, metalness: 0.05 })
      );
      triton.position.set(def.size * 1.9, -0.05, 0);
      tritonPivot.add(triton);
      group.add(tritonPivot);
      group.userData.spinChild = tritonPivot;
    }

    // Subtle selection halo ring (hidden until clicked)
    const selectHalo = new THREE.Mesh(
      new THREE.TorusGeometry(def.size * 1.95, 0.024, 8, 36),
      new THREE.MeshBasicMaterial({
        color: '#ffe099',
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      })
    );
    selectHalo.rotation.x = Math.PI / 2;
    group.add(selectHalo);

    planets.push({ def, group, track, selectHalo });
  });

  return { planets, tracks, interactables };
}

/**
 * Builds 6 orbiting floating satellite islets with sculpted rock undersides, beacons, and pines.
 */
function buildFloatingIslets(materials) {
  const rng = createSeededRng(314159);
  const islets = [];
  const pineMatBase = new THREE.MeshStandardMaterial({ color: '#2f5a4f', roughness: 0.82, metalness: 0.04 });

  for (let i = 0; i < 6; i += 1) {
    const group = new THREE.Group();
    const scale = 0.85 + rng() * 0.58;
    const orbitRadius = 19.5 + rng() * 9.5;
    const orbitSpeed = (0.055 + rng() * 0.04) * (i % 2 === 0 ? 1 : -1);
    const baseHeight = 0.2 + (i % 3) * 2.5 + (rng() - 0.5) * 0.9;
    const phase = (i / 6) * Math.PI * 2 + 0.55;

    const coneGeo = new THREE.ConeGeometry(1.58 * scale, 3.3 * scale, 9);
    coneGeo.rotateX(Math.PI);
    const body = new THREE.Mesh(coneGeo, materials.basalt);
    body.position.y = -1.65 * scale;
    group.add(body);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.52 * scale, 0.08 * scale, 8, 18),
      materials.brass
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.02 * scale;
    group.add(rim);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(1.54 * scale, 1.48 * scale, 0.32 * scale, 9),
      materials.travertine
    );
    cap.position.y = 0.16 * scale;
    group.add(cap);

    // Floating crystal stalactite rock cluster hanging underneath each islet
    for (let s = 0; s < 3; s += 1) {
      const sa = (s / 3) * Math.PI * 2 + rng() * 0.6;
      const stal = new THREE.Mesh(
        new THREE.ConeGeometry(0.28 * scale, (1.1 + rng() * 0.9) * scale, 5),
        materials.basalt
      );
      stal.rotation.x = Math.PI;
      stal.position.set(Math.cos(sa) * 0.85 * scale, -1.6 * scale, Math.sin(sa) * 0.85 * scale);
      group.add(stal);
    }

    // Orbiting luminous halo ring around each floating island
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.15 * scale, 0.032 * scale, 8, 42),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ffd88a' : '#8fd9cf',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    haloRing.rotation.x = Math.PI / 2 + 0.18;
    haloRing.position.y = 0.25 * scale;
    group.add(haloRing);

    let beaconBeam = null;
    if (i % 2 === 0) {
      // Miniature stone beacon tower with warm glowing spire & upward light beam
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18 * scale, 0.34 * scale, 1.9 * scale, 6),
        materials.travertine
      );
      spire.position.y = 1.15 * scale;
      group.add(spire);
      const brazier = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22 * scale, 0),
        materials.lanternGlow
      );
      brazier.position.y = 2.38 * scale;
      group.add(brazier);

      beaconBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06 * scale, 0.42 * scale, 12.5 * scale, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: '#ffd784',
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      beaconBeam.position.y = 8.4 * scale;
      group.add(beaconBeam);
    } else {
      // Multi-tier sculpted cypress/pine trees
      for (let t = 0; t < 2; t += 1) {
        const treeGroup = new THREE.Group();
        treeGroup.position.set((t === 0 ? -0.42 : 0.48) * scale, 0.3 * scale, (t === 0 ? 0.32 : -0.35) * scale);
        const ts = (t === 0 ? 1.0 : 0.78) * scale;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * ts, 0.11 * ts, 0.55 * ts, 6), materials.basalt);
        trunk.position.y = 0.28 * ts;
        treeGroup.add(trunk);
        const pine = pineMatBase.clone();
        pine.color.offsetHSL((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.08);
        for (let tier = 0; tier < 3; tier += 1) {
          const foliage = new THREE.Mesh(
            new THREE.ConeGeometry((0.52 - tier * 0.13) * ts, 0.78 * ts, 7),
            pine
          );
          foliage.position.y = (0.68 + tier * 0.46) * ts;
          treeGroup.add(foliage);
        }
        group.add(treeGroup);
      }
    }

    islets.push({
      group,
      haloRing,
      beaconBeam,
      orbitRadius,
      orbitSpeed,
      baseHeight,
      phase,
      bobFreq: 0.45 + rng() * 0.35,
    });
  }
  return islets;
}

/**
 * Shimmering translucent celestial aurora curtain high overhead (dramatic in Skyward view).
 */
function createAuroraRibbon() {
  const geo = new THREE.CylinderGeometry(42, 46, 16, 72, 12, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uBoost: { value: 0 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(p.x * 0.08 + uTime * 0.6) * cos(p.z * 0.07 - uTime * 0.45) * 4.2;
        p.x += sway;
        p.y += sin(p.z * 0.09 + uTime * 0.8) * 2.2;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        float bands = sin(vUv.x * 38.0 + uTime * 1.1) * 0.5 + 0.5;
        float curtain = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        vec3 c1 = vec3(0.32, 0.92, 0.84);
        vec3 c2 = vec3(0.96, 0.78, 0.46);
        vec3 c3 = vec3(0.62, 0.52, 0.98);
        vec3 col = mix(c1, c2, smoothstep(0.2, 0.8, bands));
        col = mix(col, c3, sin(vUv.x * 16.0 - uTime * 0.5) * 0.5 + 0.5);
        float alpha = curtain * (0.14 + uBoost * 0.36) * (0.45 + 0.55 * bands);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 26.0;
  mesh.rotation.x = 0.24;
  return { mesh, material: mat };
}

/**
 * Animated diagonal shooting stars / meteors soaring across the upper sky dome.
 */
function createMeteorShower() {
  const rng = createSeededRng(99371);
  const group = new THREE.Group();
  const meteors = [];
  const geo = new THREE.CylinderGeometry(0.015, 0.14, 5.2, 6);
  geo.rotateZ(Math.PI / 2);

  for (let i = 0; i < 12; i += 1) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#ffe8b8' : '#a8e2ff',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.z = -0.38;
    mesh.rotation.y = (rng() - 0.5) * 0.6;
    group.add(mesh);
    meteors.push({
      mesh,
      mat,
      startX: -48 - rng() * 24,
      y: 16 + rng() * 24,
      z: -36 + rng() * 42,
      speed: 24 + rng() * 18,
      delay: rng() * 5.0,
      cycle: 4.5 + rng() * 3.5,
      burstAge: -1,
    });
  }
  return { group, meteors };
}

/**
 * Expanding golden shockwave ring fired whenever a camera view or Reset button is clicked.
 */
function createPulseWaves() {
  const waves = [];
  for (let i = 0; i < 2; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, i === 0 ? 0.016 : 0.01, 8, 72),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? '#ffe29a' : '#8ed6ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    mesh.rotation.x = Math.PI / 2;
    waves.push({ mesh, age: 99, duration: i === 0 ? 1.45 : 1.8, yOffset: i === 0 ? 4.95 : 0.6 });
  }
  return waves;
}

/**
 * Builds 8 articulated golden sky-gliders with flapping wings soaring around the dome.
 */
function buildSkyGliders(materials) {
  const gliders = [];
  const wingGeo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    0, 0, 0.22,
    0.72, 0, -0.08,
    0, 0, -0.32,
  ]);
  wingGeo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  wingGeo.computeVertexNormals();

  const bodyGeo = new THREE.ConeGeometry(0.08, 0.55, 5);
  bodyGeo.rotateX(Math.PI / 2);

  for (let i = 0; i < 8; i += 1) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, materials.brass);
    group.add(body);

    const leftWing = new THREE.Mesh(wingGeo, materials.goldAccent);
    const rightWing = new THREE.Mesh(wingGeo, materials.goldAccent);
    rightWing.scale.x = -1;
    group.add(leftWing);
    group.add(rightWing);

    gliders.push({
      group,
      leftWing,
      rightWing,
      radius: 9.8 + (i % 4) * 2.1,
      height: 5.2 + (i % 3) * 1.9,
      speed: 0.28 + (i % 3) * 0.09,
      phase: (i / 8) * Math.PI * 2,
      flapFreq: 4.5 + (i % 3) * 1.1,
    });
  }
  return gliders;
}

/**
 * Builds 220 rising golden light motes / sky lanterns using InstancedMesh.
 */
function buildSkyLanternMotes() {
  const count = 180;
  const rng = createSeededRng(20261231);
  const geo = new THREE.SphereGeometry(0.055, 8, 8);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const data = [];
  for (let i = 0; i < count; i += 1) {
    const angle = rng() * Math.PI * 2;
    const radius = 9.5 + rng() * 24.5;
    const yBase = -6.0 + rng() * 22.0;
    const riseSpeed = 0.22 + rng() * 0.48;
    const drift = 0.35 + rng() * 0.65;
    const scale = 0.45 + rng() * 0.85;
    data.push({ angle, radius, yBase, riseSpeed, drift, scale, phase: rng() * Math.PI * 2 });
    _color.setHSL(0.095 + rng() * 0.05, 0.88, 0.74 + rng() * 0.18);
    mesh.setColorAt(i, _color);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  return { mesh, data };
}

/**
 * Procedural Web Audio synthesizer for celestial ambient drone & gentle bell chimes.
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
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    // Soft fifth harmonic drone pad
    [130.81, 196.0, 261.63].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 1 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.06 : 0.032;
      osc.connect(g);
      g.connect(masterGain);
      osc.start();
    });
    return ctx;
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      const ac = ensureContext();
      if (!ac) return false;
      if (ac.state === 'suspended') ac.resume();
      enabled = !enabled;
      masterGain.gain.setTargetAtTime(enabled ? 0.35 : 0.0, ac.currentTime, 0.25);
      return enabled;
    },
    chime(freq = 523.25) {
      if (!enabled || !ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.09, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 1.5);
    },
    dispose() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}

function initApp() {
  const canvas = document.getElementById('scene-canvas');
  const topBar = document.getElementById('top-bar');
  const bottomBar = document.getElementById('bottom-bar');
  const readoutEl = document.getElementById('selected-readout');
  const speedReadoutEl = document.getElementById('speed-readout');
  const btnPlay = document.getElementById('btn-play');
  const btnExplode = document.getElementById('btn-explode');
  const btnSound = document.getElementById('btn-sound');
  const btnReset = document.getElementById('btn-reset');
  const selectMood = document.getElementById('select-mood');
  const rangeSpeed = document.getElementById('range-speed');

  const viewButtons = {
    overview: document.getElementById('btn-view-overview'),
    core: document.getElementById('btn-view-core'),
    islets: document.getElementById('btn-view-islets'),
    skyward: document.getElementById('btn-view-skyward'),
  };

  if (!(canvas instanceof HTMLCanvasElement)) return;

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    if (readoutEl) readoutEl.textContent = 'WebGL unavailable in this browser.';
    return;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const initialMood = LIGHTING_MOODS.twilight;
  scene.fog = new THREE.FogExp2(initialMood.fogColor, initialMood.fogDensity);
  scene.background = new THREE.Color(initialMood.skyMid);

  // Zero-dependency procedural studio environment reflections for PBR metals
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 420);
  camera.position.set(...CAMERA_PRESETS.overview.position);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...CAMERA_PRESETS.overview.target);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.minDistance = 4.2;
  controls.maxDistance = 46;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.update();

  // Balanced 3-point warm/cool lighting rig
  const keyLight = new THREE.DirectionalLight(initialMood.keyColor, initialMood.keyIntensity);
  keyLight.position.set(...initialMood.keyPosition);
  keyLight.castShadow = !isSoftwareGl;
  if (keyLight.castShadow) {
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 55;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const hemiLight = new THREE.HemisphereLight(
    initialMood.hemiSky,
    initialMood.hemiGround,
    initialMood.hemiIntensity
  );
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(initialMood.rimColor, initialMood.rimIntensity);
  rimLight.position.set(-14, 9, -18);
  scene.add(rimLight);

  const coreLight = new THREE.PointLight('#ffbd63', 42, 22, 2);
  coreLight.position.set(0, 4.4, 0);
  scene.add(coreLight);

  // Shared PBR materials library
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const brushedBump = makeBrushedMetalBump(maxAniso);
  const dialTextures = makeCompassDialTextures(maxAniso);
  const shadowTex = makeContactShadowTexture();

  const materials = {
    travertine: new THREE.MeshStandardMaterial({
      color: '#cbc2b3',
      bumpMap: brushedBump,
      bumpScale: 0.025,
      roughness: 0.78,
      metalness: 0.05,
    }),
    basalt: new THREE.MeshStandardMaterial({
      color: '#3c414d',
      bumpMap: brushedBump,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.08,
    }),
    obsidian: new THREE.MeshStandardMaterial({
      color: '#1b2232',
      roughness: 0.18,
      metalness: 0.72,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: '#cfa052',
      bumpMap: brushedBump,
      bumpScale: 0.02,
      roughness: 0.26,
      metalness: 0.92,
    }),
    roseBrass: new THREE.MeshStandardMaterial({
      color: '#c98862',
      roughness: 0.28,
      metalness: 0.9,
    }),
    goldAccent: new THREE.MeshStandardMaterial({
      color: '#f0cb78',
      roughness: 0.18,
      metalness: 0.96,
    }),
    bluedSteel: new THREE.MeshStandardMaterial({
      color: '#4a648c',
      roughness: 0.3,
      metalness: 0.88,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: '#fff2cf',
      emissive: '#ffab4c',
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metalness: 0.1,
    }),
  };

  // Assemble the entire 3D world
  const skyDome = createSkyDome(initialMood);
  scene.add(skyDome.mesh);

  const cloudSea = createCloudSea(initialMood);
  scene.add(cloudSea.mesh);

  const sanctuary = buildSanctuaryIsland(materials, dialTextures, shadowTex, isSoftwareGl);
  scene.add(sanctuary.group);

  // Orrery assembly elevated gracefully above the central pedestal with full ring clearance
  const orreryRoot = new THREE.Group();
  orreryRoot.position.y = 4.95;
  scene.add(orreryRoot);

  const solarCore = createSolarCore();
  orreryRoot.add(solarCore.group);

  const astrolabeRings = buildAstrolabeRings(materials);
  astrolabeRings.forEach(({ pivot }) => orreryRoot.add(pivot));

  const { planets, tracks, interactables } = buildPlanetsAndTracks(materials, maxAniso);
  interactables.push(solarCore.coreMesh);
  tracks.forEach((t) => orreryRoot.add(t));
  planets.forEach(({ group }) => orreryRoot.add(group));

  const islets = buildFloatingIslets(materials);
  islets.forEach(({ group }) => scene.add(group));

  const skyGliders = buildSkyGliders(materials);
  skyGliders.forEach(({ group }) => scene.add(group));

  const lanternMotes = buildSkyLanternMotes();
  scene.add(lanternMotes.mesh);

  const aurora = createAuroraRibbon();
  scene.add(aurora.mesh);

  const meteorShower = createMeteorShower();
  scene.add(meteorShower.group);

  const pulseWaves = createPulseWaves();
  pulseWaves.forEach((w) => scene.add(w.mesh));

  const audio = createAudioEngine();

  // Application state
  const state = {
    playing: true,
    exploded: false,
    explodeCurrent: 0,
    speed: 1.0,
    simTime: 0,
    moodKey: 'twilight',
    viewKey: 'overview',
    selectedId: null,
    camAnim: null,
    ringSurge: 0,
    isletFlare: 0,
    auroraBoost: 0,
    coreFlare: 0,
    showerBurstTimer: 0,
    disposed: false,
  };

  function triggerPulse(colorA = '#ffe29a', colorB = '#8ed6ff') {
    pulseWaves[0].age = 0;
    pulseWaves[0].mesh.material.color.set(colorA);
    pulseWaves[1].age = -0.14;
    pulseWaves[1].mesh.material.color.set(colorB);
  }

  // Resize canvas cleanly using HTML attributes (NO CSS style writes!)
  function syncViewportSize() {
    const headerH = topBar ? topBar.getBoundingClientRect().height : 46;
    const footerH = bottomBar ? bottomBar.getBoundingClientRect().height : 42;
    const { width, height } = computeCanvasSize(window.innerWidth, window.innerHeight, headerH, footerH);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    canvas.width = Math.floor(width * renderer.getPixelRatio());
    canvas.height = Math.floor(height * renderer.getPixelRatio());
  }
  syncViewportSize();
  window.addEventListener('resize', syncViewportSize);

  function setActiveViewButton(viewKey) {
    state.viewKey = viewKey;
    document.body.setAttribute('data-view', viewKey);
    Object.entries(viewButtons).forEach(([key, btn]) => {
      if (btn) btn.setAttribute('aria-pressed', key === viewKey ? 'true' : 'false');
    });
  }

  function transitionToCamera(presetKey, isReset = false) {
    const preset = CAMERA_PRESETS[presetKey];
    if (!preset) return;
    setActiveViewButton(presetKey);

    const startPos = [camera.position.x, camera.position.y, camera.position.z];
    const startTarget = [controls.target.x, controls.target.y, controls.target.z];
    const endPos = [...preset.position];
    const endTarget = [...preset.target];

    // Lift midpoint into a sweeping curved quadratic Bezier flight arc
    const midPos = [
      (startPos[0] + endPos[0]) * 0.5 + (isReset ? -9 : presetKey === 'islets' ? -7 : presetKey === 'overview' ? 6 : 0),
      Math.max(startPos[1], endPos[1]) + preset.arcLift,
      (startPos[2] + endPos[2]) * 0.5 + (isReset ? 10 : presetKey === 'skyward' ? 6 : 0),
    ];

    state.camAnim = {
      elapsed: 0,
      duration: isReset ? 1.5 : preset.duration,
      startPos,
      midPos,
      endPos,
      startTarget,
      endTarget,
      fovBoost: isReset ? 11.5 : preset.fovBoost,
    };

    // Unique animated flourish per button
    if (presetKey === 'overview' || isReset) {
      triggerPulse('#ffe29a', '#9acdff');
      state.coreFlare = 1.0;
      state.ringSurge = isReset ? 1.6 : 0.9;
    } else if (presetKey === 'core') {
      triggerPulse('#ffbd63', '#ffeab3');
      state.coreFlare = 1.5;
      state.ringSurge = 2.2;
    } else if (presetKey === 'islets') {
      triggerPulse('#7fe8dc', '#ffd88a');
      state.isletFlare = 1.0;
      state.ringSurge = 0.8;
    } else if (presetKey === 'skyward') {
      triggerPulse('#90d2ff', '#d4a6ff');
      state.auroraBoost = 1.0;
      state.showerBurstTimer = 4.2;
      meteorShower.meteors.forEach((m, idx) => {
        m.burstAge = -idx * 0.14;
      });
    }

    audio.chime(
      isReset ? 440 : presetKey === 'core' ? 659.25 : presetKey === 'islets' ? 587.33 : presetKey === 'skyward' ? 783.99 : 523.25
    );
  }

  // Cancel scripted camera glide immediately when the user grabs OrbitControls
  controls.addEventListener('start', () => {
    state.camAnim = null;
    if (Math.abs(camera.fov - 44) > 0.1) {
      camera.fov = 44;
      camera.updateProjectionMatrix();
    }
  });

  // Wire UI buttons
  Object.entries(viewButtons).forEach(([key, btn]) => {
    if (btn) btn.addEventListener('click', () => transitionToCamera(key, false));
  });

  if (btnReset) {
    btnReset.addEventListener('click', () => {
      state.selectedId = null;
      state.exploded = false;
      state.playing = true;
      state.speed = 1.0;
      state.moodKey = 'twilight';
      document.body.setAttribute('data-selected', 'None');
      document.body.setAttribute('data-exploded', 'false');
      document.body.setAttribute('data-playing', 'true');
      document.body.setAttribute('data-mood', 'twilight');
      if (btnExplode) {
        btnExplode.textContent = 'Explode';
        btnExplode.setAttribute('aria-pressed', 'false');
      }
      if (btnPlay) {
        btnPlay.textContent = 'Pause';
        btnPlay.setAttribute('aria-pressed', 'true');
      }
      if (selectMood) selectMood.value = 'twilight';
      if (rangeSpeed) rangeSpeed.value = '1';
      if (speedReadoutEl) speedReadoutEl.textContent = '1.0x';
      if (readoutEl) readoutEl.textContent = 'Drag to orbit · Scroll to zoom · Click any body';
      transitionToCamera('overview', true);
    });
  }

  if (btnPlay) {
    btnPlay.addEventListener('click', () => {
      state.playing = !state.playing;
      btnPlay.textContent = state.playing ? 'Pause' : 'Play';
      btnPlay.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
      document.body.setAttribute('data-playing', state.playing ? 'true' : 'false');
      audio.chime(state.playing ? 587.33 : 392.0);
    });
  }

  if (btnExplode) {
    btnExplode.addEventListener('click', () => {
      state.exploded = !state.exploded;
      btnExplode.textContent = state.exploded ? 'Assemble' : 'Explode';
      btnExplode.setAttribute('aria-pressed', state.exploded ? 'true' : 'false');
      document.body.setAttribute('data-exploded', state.exploded ? 'true' : 'false');
      audio.chime(state.exploded ? 783.99 : 440.0);
    });
  }

  if (selectMood) {
    selectMood.addEventListener('change', (ev) => {
      const val = ev.target.value;
      if (LIGHTING_MOODS[val]) {
        state.moodKey = val;
        document.body.setAttribute('data-mood', val);
        audio.chime(493.88);
      }
    });
  }

  if (rangeSpeed) {
    rangeSpeed.addEventListener('input', (ev) => {
      state.speed = clampSpeed(parseFloat(ev.target.value));
      if (speedReadoutEl) speedReadoutEl.textContent = `${state.speed.toFixed(1)}x`;
    });
  }

  if (btnSound) {
    btnSound.addEventListener('click', () => {
      const on = audio.toggle();
      btnSound.textContent = on ? 'Sound On' : 'Sound Off';
      btnSound.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) audio.chime(523.25);
    });
  }

  // Click raycasting on planets & solar core
  const raycaster = new THREE.Raycaster();
  let pointerDownX = 0;
  let pointerDownY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (moved > 6) return; // ignore orbit drags
    const rect = canvas.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(_pointer, camera);
    const hits = raycaster.intersectObjects(interactables, false);
    if (hits.length > 0) {
      const info = hits[0].object.userData;
      if (info && info.name) {
        state.selectedId = info.bodyId;
        document.body.setAttribute('data-selected', info.name);
        if (readoutEl) readoutEl.textContent = `${info.name} — ${info.summary}`;
        audio.chime(info.bodyId === 'sol-core' ? 440 : 659.25);
      }
    }
  });

  // WebGL context loss safety
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (readoutEl) readoutEl.textContent = 'WebGL context paused — restoring…';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (readoutEl) readoutEl.textContent = 'Drag to orbit · Scroll to zoom · Click any body';
  });

  // Pre-warm shaders on real GPUs
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Animation pacing (afterDraw on software WebGL so headless Chromium never stalls)
  let frameId = 0;
  let lastNow = performance.now();

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (state.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  function updateLighting(dt) {
    const mood = LIGHTING_MOODS[state.moodKey] || LIGHTING_MOODS.twilight;
    const k = 2.6;

    skyDome.material.uniforms.uTopColor.value.lerp(_color.set(mood.skyTop), 1 - Math.exp(-k * dt));
    skyDome.material.uniforms.uMidColor.value.lerp(_color.set(mood.skyMid), 1 - Math.exp(-k * dt));
    skyDome.material.uniforms.uHorizonColor.value.lerp(_color.set(mood.skyHorizon), 1 - Math.exp(-k * dt));
    skyDome.material.uniforms.uSunColor.value.lerp(_color.set(mood.sunColor), 1 - Math.exp(-k * dt));
    _vec3.set(...mood.sunDir).normalize();
    skyDome.material.uniforms.uSunDir.value.lerp(_vec3, 1 - Math.exp(-k * dt));
    skyDome.material.uniforms.uStarOpacity.value = damp(
      skyDome.material.uniforms.uStarOpacity.value,
      mood.starOpacity,
      k,
      dt
    );

    cloudSea.material.uniforms.uLitColor.value.lerp(_color.set(mood.cloudColor), 1 - Math.exp(-k * dt));
    cloudSea.material.uniforms.uShadowColor.value.lerp(_color.set(mood.cloudShadow), 1 - Math.exp(-k * dt));
    cloudSea.material.uniforms.uFogColor.value.lerp(_color.set(mood.fogColor), 1 - Math.exp(-k * dt));

    _colorTarget.set(mood.fogColor);
    scene.fog.color.lerp(_colorTarget, 1 - Math.exp(-k * dt));
    scene.fog.density = damp(scene.fog.density, mood.fogDensity, k, dt);
    scene.background.copy(scene.fog.color);

    keyLight.color.lerp(_color.set(mood.keyColor), 1 - Math.exp(-k * dt));
    keyLight.intensity = damp(keyLight.intensity, mood.keyIntensity, k, dt);
    _vec3b.set(...mood.keyPosition);
    keyLight.position.lerp(_vec3b, 1 - Math.exp(-k * dt));

    hemiLight.color.lerp(_color.set(mood.hemiSky), 1 - Math.exp(-k * dt));
    hemiLight.groundColor.lerp(_color.set(mood.hemiGround), 1 - Math.exp(-k * dt));
    hemiLight.intensity = damp(hemiLight.intensity, mood.hemiIntensity, k, dt);

    rimLight.color.lerp(_color.set(mood.rimColor), 1 - Math.exp(-k * dt));
    rimLight.intensity = damp(rimLight.intensity, mood.rimIntensity, k, dt);
  }

  function updateScene(dt) {
    if (state.playing) {
      state.simTime += dt * state.speed;
    }
    const t = state.simTime;

    // Smooth exploded-view transition
    state.explodeCurrent = damp(state.explodeCurrent, state.exploded ? 1.0 : 0.0, 4.5, dt);
    const ex = state.explodeCurrent;

    // Decay interactive flourish bursts smoothly
    state.ringSurge = damp(state.ringSurge, 0, 2.2, dt);
    state.isletFlare = damp(state.isletFlare, 0, 1.3, dt);
    state.auroraBoost = damp(state.auroraBoost, state.viewKey === 'skyward' ? 0.65 : 0, 1.4, dt);
    state.coreFlare = damp(state.coreFlare, 0, 2.4, dt);
    if (state.showerBurstTimer > 0) state.showerBurstTimer = Math.max(0, state.showerBurstTimer - dt);

    // Shader uniforms
    skyDome.material.uniforms.uTime.value = t;
    cloudSea.material.uniforms.uTime.value = t;
    solarCore.coreMat.uniforms.uTime.value = t;
    solarCore.coronaMat.uniforms.uTime.value = t;
    aurora.material.uniforms.uTime.value = t;
    aurora.material.uniforms.uBoost.value = state.auroraBoost;

    // Breathing glow + click flare on solar core sprite & core light
    const pulse = 1 + Math.sin(t * 2.1) * 0.06 + state.coreFlare * 0.42;
    solarCore.sprite.scale.set(4.8 * pulse, 4.8 * pulse, 1);
    coreLight.intensity = 40 + Math.sin(t * 2.1) * 5.0 + state.coreFlare * 48;

    // Subtle levitating bob of entire floating observatory sanctuary
    sanctuary.group.position.y = Math.sin(t * 0.55) * 0.14;
    orreryRoot.position.y = 4.95 + Math.sin(t * 0.55) * 0.14 + ex * 0.9;

    // Counter-rotating concentric astrolabe rings with harmonic surge on button click
    astrolabeRings.forEach(({ pivot, spec }, idx) => {
      pivot.rotation.y = t * spec.speedY + state.ringSurge * (idx % 2 === 0 ? 1.1 : -1.1);
      pivot.rotation.x = spec.tiltX + Math.sin(t * spec.speedX) * 0.16;
      pivot.position.y = computeRingExplodeOffset(idx, astrolabeRings.length, ex);
    });

    // Orbiting composite planets + Wayfarer probe
    planets.forEach(({ def, group, track, selectHalo }) => {
      const [px, py, pz] = computeOrbitPosition(def, t, ex);
      group.position.set(px, py, pz);
      if (def.id === 'solaris-glider') {
        const [nx, ny, nz] = computeOrbitPosition(def, t + 0.04, ex);
        group.lookAt(nx, ny + orreryRoot.position.y, nz);
      } else {
        group.rotation.y = t * 0.6 + def.phase;
      }
      if (group.userData.spinChild) {
        group.userData.spinChild.rotation.y = t * 1.45;
      }
      const expandScale = 1 + ex * 0.42;
      track.scale.setScalar(expandScale);
      track.position.y = ex * 1.15;

      const isSelected = state.selectedId === def.id;
      selectHalo.material.opacity = damp(selectHalo.material.opacity, isSelected ? 0.9 : 0.0, 8, dt);
      selectHalo.rotation.z = t * 1.2;
    });

    // Floating satellite islets drifting with glowing beacon beams & orbiting rune halos
    islets.forEach((islet, idx) => {
      const swirlBoost = state.isletFlare * 0.35;
      const a = t * (islet.orbitSpeed + swirlBoost * (idx % 2 === 0 ? 0.2 : -0.2)) + islet.phase;
      islet.group.position.set(
        Math.cos(a) * islet.orbitRadius,
        islet.baseHeight + Math.sin(t * islet.bobFreq + islet.phase) * 0.6 + state.isletFlare * 1.15,
        Math.sin(a) * islet.orbitRadius
      );
      islet.group.rotation.y = -a * 0.5;
      islet.haloRing.rotation.z = t * (0.65 + state.isletFlare * 1.5) + idx;
      islet.haloRing.material.opacity = 0.42 + state.isletFlare * 0.42 + Math.sin(t * 2.0 + idx) * 0.1;
      if (islet.beaconBeam) {
        islet.beaconBeam.material.opacity = 0.18 + state.isletFlare * 0.46 + Math.sin(t * 2.4 + idx) * 0.04;
      }
    });

    // Expanding golden shockwave pulse rings
    pulseWaves.forEach((w) => {
      if (w.age < w.duration) {
        w.age += dt;
        const ps = computePulseState(w.age, w.duration);
        w.mesh.position.y = w.yOffset;
        w.mesh.scale.setScalar(ps.scale);
        w.mesh.material.opacity = ps.opacity;
      } else {
        w.mesh.material.opacity = 0;
      }
    });

    // Shooting star / meteor streaks soaring across the upper sky
    meteorShower.meteors.forEach((m) => {
      if (state.showerBurstTimer > 0 && m.burstAge < 2.2) {
        m.burstAge += dt;
        if (m.burstAge >= 0) {
          const p = m.burstAge / 1.85;
          if (p <= 1) {
            m.mesh.position.set(m.startX + p * 105, m.y - p * 26, m.z);
            m.mat.opacity = Math.sin(p * Math.PI) * 0.92;
          } else {
            m.mat.opacity = 0;
          }
        }
      } else {
        const localT = (t + m.delay) % m.cycle;
        if (localT < 1.35) {
          const p = localT / 1.35;
          m.mesh.position.set(m.startX + p * 98, m.y - p * 24, m.z);
          m.mat.opacity = Math.sin(p * Math.PI) * 0.48;
        } else {
          m.mat.opacity = 0;
        }
      }
    });

    // Articulated flapping sky-gliders circling the observatory dome
    skyGliders.forEach((g) => {
      const a = t * g.speed + g.phase;
      const x = Math.cos(a) * g.radius;
      const z = Math.sin(a) * g.radius;
      const y = g.height + Math.sin(t * 0.9 + g.phase) * 0.85;
      g.group.position.set(x, y, z);

      const na = a + 0.05;
      _vec3c.set(Math.cos(na) * g.radius, g.height + Math.sin((t + 0.15) * 0.9 + g.phase) * 0.85, Math.sin(na) * g.radius);
      g.group.lookAt(_vec3c);

      const flap = computeWingFlap(t, g.flapFreq, g.phase);
      g.leftWing.rotation.z = flap;
      g.rightWing.rotation.z = -flap;
    });

    // 180 rising lantern motes (InstancedMesh, zero GC)
    for (let i = 0; i < lanternMotes.data.length; i += 1) {
      const m = lanternMotes.data[i];
      const yCycle = ((m.yBase + t * m.riseSpeed + 10) % 26) - 10;
      const swirl = m.angle + t * 0.04 * m.drift;
      _dummy.position.set(
        Math.cos(swirl) * m.radius + Math.sin(t * m.drift + m.phase) * 0.55,
        yCycle,
        Math.sin(swirl) * m.radius + Math.cos(t * m.drift + m.phase) * 0.55
      );
      _dummy.rotation.set(0, t + m.phase, 0);
      const fade = Math.sin(((yCycle + 10) / 26) * Math.PI);
      _dummy.scale.setScalar(m.scale * Math.max(0.15, fade));
      _dummy.updateMatrix();
      lanternMotes.mesh.setMatrixAt(i, _dummy.matrix);
    }
    lanternMotes.mesh.instanceMatrix.needsUpdate = true;

    // Dramatic curved quadratic Bezier camera flight with cubic ease & FOV swoop
    if (state.camAnim) {
      state.camAnim.elapsed += dt;
      const rawT = Math.min(1, state.camAnim.elapsed / state.camAnim.duration);
      const easedT = easeInOutCubic(rawT);
      const [cx, cy, cz] = evaluateBezierArc(
        state.camAnim.startPos,
        state.camAnim.midPos,
        state.camAnim.endPos,
        easedT
      );
      camera.position.set(cx, cy, cz);

      controls.target.set(
        state.camAnim.startTarget[0] + (state.camAnim.endTarget[0] - state.camAnim.startTarget[0]) * easedT,
        state.camAnim.startTarget[1] + (state.camAnim.endTarget[1] - state.camAnim.startTarget[1]) * easedT,
        state.camAnim.startTarget[2] + (state.camAnim.endTarget[2] - state.camAnim.startTarget[2]) * easedT
      );

      camera.fov = computeTransitionFov(44, state.camAnim.fovBoost, rawT);
      camera.updateProjectionMatrix();

      if (rawT >= 1) {
        camera.fov = 44;
        camera.updateProjectionMatrix();
        state.camAnim = null;
      }
    }

    updateLighting(dt);
    controls.update();
  }

  function tick() {
    if (state.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    updateScene(dt);
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  // Expose light clean read-only handle for page teardown if ever needed
  window.addEventListener('beforeunload', () => {
    state.disposed = true;
    window.cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
    window.removeEventListener('resize', syncViewportSize);
    controls.dispose();
    audio.dispose();
    renderer.dispose();
  });

  tick();
}

initApp();
