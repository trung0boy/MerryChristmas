(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (min, max) => min + Math.random() * (max - min);
  const wrap = (v, m) => ((v % m) + m) % m;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const canvas = document.getElementById('treeCanvas');
  const ctx = canvas.getContext('2d', { alpha: true });
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d');
  const modeBadge = document.getElementById('modeBadge');
  const modeName = document.getElementById('modeName');
  const hint = document.getElementById('hint');
  const toast = document.getElementById('toast');
  const musicBtn = document.getElementById('musicBtn');
  const musicTip = document.getElementById('musicTip');
  const replayBtn = document.getElementById('replayBtn');
  const rotateBtn = document.getElementById('rotateBtn');
  const rotateTip = document.getElementById('rotateTip');
  const audio = document.getElementById('bgMusic');
  const intro = document.getElementById('intro');

  const INTRO_DURATION = 3200;
  const INTRO_FADE = 900;
  const DRAW_DURATION = 3.35;
  const AUTO_SPEED = 0.2;
  const ROT_PER_PX = 0.0072;
  const MUSIC_VOLUME = 0.55;

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbCss(c, a = 1) {
    return a >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  }

  function makeColorInfo(rgb, key) {
    const light = rgb.map((v) => Math.round(v + (255 - v) * 0.62));
    const mid = rgb.map((v) => Math.round(v + (255 - v) * 0.36));
    const dark = rgb.map((v) => Math.round(v * 0.38));
    return {
      key,
      rgb,
      light,
      mid,
      dark,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      rgbCss: rgbCss(rgb),
      lightCss: rgbCss(light),
      midCss: rgbCss(mid),
      darkCss: rgbCss(dark),
    };
  }

  function hslToRgb(h, s, l) {
    h = wrap(h, 360) / 360;
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue = (t) => {
      t = wrap(t, 1);
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 0.5) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return [Math.round(hue(h + 1 / 3) * 255), Math.round(hue(h) * 255), Math.round(hue(h - 1 / 3) * 255)];
  }

  const RAW_MODES = [
    { name: 'Cổ điển', accent: '#ffd166', colors: ['#ff4d5a', '#ffd166', '#4da3f8', '#c084fc', '#ff9f43'] },
    { name: 'Băng giá', accent: '#8bdcff', colors: ['#7dd3fc', '#e0f2fe', '#38bdf8', '#a5b4fc', '#67e8f9'] },
    { name: 'Ấm áp', accent: '#ffb347', colors: ['#ffb347', '#ffd166', '#ff6b6b', '#ffe8a3', '#ff8c42'] },
    { name: 'Cầu vồng', accent: '#f0abfc', rainbow: true, colors: ['#ff5c8a', '#ffd166', '#4ade80', '#38bdf8', '#c084fc'] },
    { name: 'Ngọc lục bảo', accent: '#34d399', colors: ['#34d399', '#a3e635', '#fde047', '#2dd4bf', '#86efac'] },
  ];

  const MODES = RAW_MODES.map((raw, mi) => ({
    ...raw,
    cols: raw.colors.map((hex, i) => makeColorInfo(hexToRgb(hex), `mode-${mi}-${i}`)),
  }));

  const GOLD_COL = makeColorInfo([255, 210, 112], 'fx-gold');
  const WHITE_COL = makeColorInfo([242, 248, 255], 'fx-white');
  const AMBER_COL = makeColorInfo([255, 164, 72], 'fx-amber');
  const STAR_COL = makeColorInfo([230, 242, 255], 'star-white');
  const FX_PALETTES = [
    ['#ff5c7a', '#ffd166', '#5ee7ff', '#c084fc', '#7dffb2'],
    ['#ff7aa8', '#ffd166', '#b388ff', '#5eead4', '#ff9f5a'],
    ['#5ee7ff', '#ffd166', '#ff6b8b', '#c084fc', '#7dffb2'],
    ['#ff5c8a', '#ffd166', '#4ade80', '#38bdf8', '#c084fc'],
    ['#ff7aa8', '#ffd166', '#5ee7ff', '#c084fc', '#ff9f5a'],
  ].map((list, mi) => list.map((hex, i) => makeColorInfo(hexToRgb(hex), `fx-${mi}-${i}`)));

  const haloCache = new Map();

  function getHalo(col) {
    let c = haloCache.get(col.key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,0.96)');
    grd.addColorStop(0.16, col.lightCss);
    grd.addColorStop(0.38, rgbCss(col.rgb, 0.62));
    grd.addColorStop(0.68, rgbCss(col.rgb, 0.16));
    grd.addColorStop(1, rgbCss(col.rgb, 0));
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    haloCache.set(col.key, c);
    return c;
  }

  const rainbowCache = new Map();

  function rainbowColor(index) {
    const hue = (Math.round(wrap(time * 36 + index * 72, 360) / 8) * 8) % 360;
    let col = rainbowCache.get(hue);
    if (!col) {
      col = makeColorInfo(hslToRgb(hue, 0.86, 0.64), `rainbow-${hue}`);
      rainbowCache.set(hue, col);
    }
    return col;
  }

  function ornamentColor(mode, index) {
    return mode.rainbow ? rainbowColor(index) : mode.cols[index];
  }

  function makeSparkSprite(hex, strength) {
    const rgb = hexToRgb(hex);
    const light = rgb.map((v) => Math.round(v + (255 - v) * 0.72));
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.12, rgbCss(light, 1));
    grd.addColorStop(0.3, rgbCss(rgb, 0.88 * strength));
    grd.addColorStop(0.56, rgbCss(rgb, 0.24 * strength));
    grd.addColorStop(0.8, rgbCss(rgb, 0.05 * strength));
    grd.addColorStop(1, rgbCss(rgb, 0));
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    return c;
  }

  function makeSoftSprite(rgb) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, rgbCss(rgb, 0.8));
    grd.addColorStop(0.35, rgbCss(rgb, 0.38));
    grd.addColorStop(0.7, rgbCss(rgb, 0.08));
    grd.addColorStop(1, rgbCss(rgb, 0));
    x.fillStyle = grd;
    x.fillRect(0, 0, 64, 64);
    return c;
  }

  function makeStarGlowSprite() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(255,250,226,0.95)');
    grd.addColorStop(0.13, 'rgba(255,224,136,0.62)');
    grd.addColorStop(0.36, 'rgba(255,192,78,0.24)');
    grd.addColorStop(0.68, 'rgba(255,164,48,0.07)');
    grd.addColorStop(1, 'rgba(255,150,30,0)');
    x.fillStyle = grd;
    x.fillRect(0, 0, 256, 256);
    return c;
  }

  const ballCache = new Map();

  function getBallSprite(col) {
    let c = ballCache.get(col.key);
    if (c) return c;
    const size = 96;
    const r = 44;
    const mid = size / 2;
    c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const x = c.getContext('2d');
    const grd = x.createRadialGradient(mid - r * 0.34, mid - r * 0.4, r * 0.05, mid, mid, r * 1.08);
    grd.addColorStop(0, col.lightCss);
    grd.addColorStop(0.46, col.rgbCss);
    grd.addColorStop(1, col.darkCss);
    x.fillStyle = grd;
    x.beginPath();
    x.arc(mid, mid, r, 0, TAU);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.24)';
    x.lineWidth = Math.max(1, r * 0.09);
    x.beginPath();
    x.arc(mid, mid, r - x.lineWidth * 0.5, 0, TAU);
    x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.92)';
    x.beginPath();
    x.ellipse(mid - r * 0.34, mid - r * 0.4, r * 0.28, r * 0.16, -0.65, 0, TAU);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,0.2)';
    x.beginPath();
    x.ellipse(mid + r * 0.3, mid + r * 0.42, r * 0.3, r * 0.12, -0.55, 0, TAU);
    x.fill();
    ballCache.set(col.key, c);
    return c;
  }

  const FOLIAGE_HEX = ['#0a4a34', '#0d6143', '#118052', '#179a63', '#24b878', '#4bd69a', '#86efc0', '#0f8f86', '#0b5e5a', '#b9f6d6', '#f6d365'];
  const FOLIAGE_WEIGHTS = [0.16, 0.2, 0.2, 0.15, 0.11, 0.07, 0.035, 0.03, 0.025, 0.015, 0.005];
  const SPIRAL_HEX = ['#fff8e1', '#ffe9a8', '#ffd56b', '#fff3c4', '#c9ffe5', '#ffe0a3'];
  const SPIRAL_WEIGHTS = [0.3, 0.24, 0.18, 0.14, 0.08, 0.06];

  function toCumulative(weights) {
    let total = 0;
    return weights.map((w) => (total += w));
  }

  const FOLIAGE_CUM = toCumulative(FOLIAGE_WEIGHTS);
  const SPIRAL_CUM = toCumulative(SPIRAL_WEIGHTS);
  const FOLIAGE_COLS = FOLIAGE_HEX.map((hex, i) => makeColorInfo(hexToRgb(hex), `foliage-${i}`));
  const SPIRAL_COLS = SPIRAL_HEX.map((hex, i) => makeColorInfo(hexToRgb(hex), `spiral-${i}`));

  function pickCumulative(cum) {
    const r = Math.random();
    for (let i = 0; i < cum.length; i++) {
      if (r <= cum[i]) return i;
    }
    return cum.length - 1;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
    }
    return arr;
  }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawFourPointStar(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
    c.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
    c.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
    c.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
    c.closePath();
    c.fill();
  }

  function starPath(c, x, y, outer, inner, points, rot) {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const radius = i % 2 === 0 ? outer : inner;
      const a = rot + (i * Math.PI) / points;
      const px = x + Math.cos(a) * radius;
      const py = y + Math.sin(a) * radius;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  }

  const g = {
    w: 0,
    h: 0,
    dpr: 1,
    cx: 0,
    baseY: 0,
    topY: 0,
    H: 0,
    R: 0,
    pivotY: 0,
    camDist: 1,
    maxPersp: 1,
    frontBaseY: 0,
    groundY: 0,
    starY: 0,
    starR: 24,
    isNarrow: false,
    coarse: false,
  };

  let time = 0;
  let lastFrame = 0;
  let introDone = false;
  let drawElapsed = 0;
  let drawProgress = 0;
  let starBurstDone = false;
  let rotation = -0.55;
  let rotationCos = 1;
  let rotationSin = 0;
  let angularVelocity = AUTO_SPEED;
  let autoRotate = true;
  let resumeDelay = 0;
  let lightMode = 0;
  let modePulse = 0;

  let hoverX = 0;
  let hoverY = 0;
  let hoverActive = false;
  let hoverRadius = 100;
  let hoverRadiusSq = 10000;
  let hoverScatter = 24;
  let hoveredGift = null;

  let foliageSprites = [];
  let spiralSprites = [];
  let softSprite = null;
  let starGlowSprite = null;
  let points = [];
  let ornaments = [];
  let treeTurns = 7;
  let gifts = [];
  let stars = [];
  let snowBack = [];
  let snowFront = [];
  let sparks = [];
  let rockets = [];
  let bursts = [];

  const GIFT_STYLES = {
    red: { base: '#c81e3a', light: '#f05a70', dark: '#7a0f24', ribbon: '#ffd166', ribbonLight: '#fff2b8', ribbonDark: '#c7932e' },
    green: { base: '#0f8a5f', light: '#39cf94', dark: '#075037', ribbon: '#fff0cf', ribbonLight: '#ffffff', ribbonDark: '#c7b28a' },
    blue: { base: '#2559d6', light: '#5a93ff', dark: '#132f7a', ribbon: '#ff8fb8', ribbonLight: '#ffc6dc', ribbonDark: '#c45686' },
    purple: { base: '#7b3fd1', light: '#aa76f2', dark: '#421d7b', ribbon: '#ffe066', ribbonLight: '#fff5ae', ribbonDark: '#c5a02f' },
    orange: { base: '#e36d1d', light: '#ff9d52', dark: '#8c3a0b', ribbon: '#62e0d2', ribbonLight: '#c4fff8', ribbonDark: '#2c9d92' },
  };

  const drag = {
    active: false,
    mode: null,
    id: -1,
    lastX: 0,
    lastY: 0,
    lastT: 0,
    startX: 0,
    startY: 0,
    moved: false,
    vel: 0,
    gift: null,
  };

  const coarseQuery = window.matchMedia('(hover: none), (pointer: coarse)');

  function initSprites() {
    foliageSprites = FOLIAGE_HEX.map((hex) => makeSparkSprite(hex, 0.78));
    spiralSprites = SPIRAL_HEX.map((hex) => makeSparkSprite(hex, 1.0));
    softSprite = makeSoftSprite([226, 240, 255]);
    starGlowSprite = makeStarGlowSprite();
  }

  function computeLayout() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const narrow = w < 640;
    g.w = w;
    g.h = h;
    g.dpr = dpr;
    g.isNarrow = narrow;
    g.coarse = coarseQuery.matches;
    g.cx = w * 0.5;
    const aspect = narrow ? 0.31 : 0.335;
    const maxHByWidth = w * (narrow ? 1.06 : 0.98);
    g.H = Math.min(h * (narrow ? 0.575 : 0.62), maxHByWidth);
    g.R = g.H * aspect;
    g.baseY = h * (narrow ? 0.75 : 0.79);
    g.topY = g.baseY - g.H;
    g.pivotY = g.topY + g.H * 0.52;
    g.camDist = g.R * 4.6;
    g.maxPersp = g.camDist / (g.camDist - g.R);
    g.frontBaseY = g.pivotY + (g.baseY - g.pivotY) * g.maxPersp;
    g.groundY = Math.min(h - 24, g.frontBaseY + Math.max(8, g.H * 0.022) + (narrow ? 8 : 12));
    g.starR = clamp(g.H * 0.062, 16, 36);
    g.starY = g.topY - g.starR * 0.16 - Math.max(2, g.H * 0.006);
    hoverRadius = clamp(g.H * 0.19, 66, 128);
    hoverRadiusSq = hoverRadius * hoverRadius;
    hoverScatter = clamp(g.R * 0.16, 16, 30);
    if (g.coarse) hoverActive = false;
  }

  function buildBackground() {
    const w = g.w;
    const h = g.h;
    const dpr = g.dpr;
    bgCanvas.width = Math.max(1, Math.round(w * dpr));
    bgCanvas.height = Math.max(1, Math.round(h * dpr));
    const c = bgCtx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;

    const blob = (x, y, r, rgb, a) => {
      const grd = c.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, rgbCss(rgb, a));
      grd.addColorStop(0.55, rgbCss(rgb, a * 0.35));
      grd.addColorStop(1, rgbCss(rgb, 0));
      c.fillStyle = grd;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const span = Math.max(w, h);
    blob(w * 0.2, h * 0.22, span * 0.48, [28, 105, 175], 0.22);
    blob(w * 0.82, h * 0.36, span * 0.42, [94, 62, 168], 0.15);
    blob(w * 0.5, h * 0.6, span * 0.46, [15, 105, 135], 0.1);
    blob(w * 0.08, h * 0.62, span * 0.3, [45, 84, 160], 0.08);

    const mr = clamp(Math.min(w, h) * 0.038, 15, 34);
    const mx = w * (g.isNarrow ? 0.83 : 0.82);
    const my = h * (g.isNarrow ? 0.105 : 0.155);
    const halo = c.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 6.4);
    halo.addColorStop(0, 'rgba(205,226,255,0.2)');
    halo.addColorStop(0.35, 'rgba(150,190,250,0.08)');
    halo.addColorStop(1, 'rgba(120,160,255,0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(mx, my, mr * 6.4, 0, TAU);
    c.fill();

    const moon = c.createRadialGradient(mx - mr * 0.35, my - mr * 0.35, mr * 0.1, mx, my, mr);
    moon.addColorStop(0, '#fffaf0');
    moon.addColorStop(0.55, '#e8eefb');
    moon.addColorStop(1, '#a9c1e3');
    c.globalAlpha = 0.92;
    c.fillStyle = moon;
    c.beginPath();
    c.arc(mx, my, mr, 0, TAU);
    c.fill();

    c.globalAlpha = 0.16;
    c.fillStyle = '#6f8fbd';
    c.beginPath();
    c.arc(mx - mr * 0.28, my - mr * 0.05, mr * 0.22, 0, TAU);
    c.fill();
    c.beginPath();
    c.arc(mx + mr * 0.22, my + mr * 0.28, mr * 0.16, 0, TAU);
    c.fill();
    c.beginPath();
    c.arc(mx + mr * 0.34, my - mr * 0.3, mr * 0.1, 0, TAU);
    c.fill();
    c.globalAlpha = 1;

    const hillY = h * 0.815;
    c.beginPath();
    c.moveTo(0, hillY + 20);
    c.bezierCurveTo(w * 0.22, hillY - 22, w * 0.4, hillY + 42, w * 0.58, hillY + 6);
    c.bezierCurveTo(w * 0.74, hillY - 24, w * 0.9, hillY + 28, w, hillY + 2);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    let grd = c.createLinearGradient(0, hillY - 30, 0, h);
    grd.addColorStop(0, 'rgba(16,42,78,0.78)');
    grd.addColorStop(0.42, 'rgba(6,20,42,0.9)');
    grd.addColorStop(1, 'rgba(2,8,18,0.98)');
    c.fillStyle = grd;
    c.fill();

    c.beginPath();
    c.moveTo(0, hillY + 20);
    c.bezierCurveTo(w * 0.22, hillY - 22, w * 0.4, hillY + 42, w * 0.58, hillY + 6);
    c.bezierCurveTo(w * 0.74, hillY - 24, w * 0.9, hillY + 28, w, hillY + 2);
    c.strokeStyle = 'rgba(165,208,255,0.16)';
    c.lineWidth = 1.3;
    c.stroke();

    const nearY = Math.min(h * 0.918, g.groundY + 28);
    c.beginPath();
    c.moveTo(0, nearY + 16);
    c.bezierCurveTo(w * 0.18, nearY - 20, w * 0.36, nearY + 26, w * 0.52, nearY + 4);
    c.bezierCurveTo(w * 0.7, nearY - 22, w * 0.86, nearY + 20, w, nearY - 6);
    c.lineTo(w, h);
    c.lineTo(0, h);
    c.closePath();
    grd = c.createLinearGradient(0, nearY - 24, 0, h);
    grd.addColorStop(0, 'rgba(120,168,230,0.2)');
    grd.addColorStop(0.25, 'rgba(22,48,86,0.72)');
    grd.addColorStop(0.68, 'rgba(5,15,32,0.94)');
    grd.addColorStop(1, 'rgba(2,7,16,1)');
    c.fillStyle = grd;
    c.fill();
    c.beginPath();
    c.moveTo(0, nearY + 16);
    c.bezierCurveTo(w * 0.18, nearY - 20, w * 0.36, nearY + 26, w * 0.52, nearY + 4);
    c.bezierCurveTo(w * 0.7, nearY - 22, w * 0.86, nearY + 20, w, nearY - 6);
    c.strokeStyle = 'rgba(190,222,255,0.24)';
    c.lineWidth = 1.4;
    c.stroke();

    c.save();
    c.translate(g.cx, g.groundY + 12);
    c.scale(1, 0.18);
    const bankR = Math.max(w * 0.42, g.R * 3.6);
    const bank = c.createRadialGradient(0, 0, 0, 0, 0, bankR);
    bank.addColorStop(0, 'rgba(176,214,255,0.24)');
    bank.addColorStop(0.45, 'rgba(120,175,245,0.1)');
    bank.addColorStop(1, 'rgba(90,150,230,0)');
    c.fillStyle = bank;
    c.beginPath();
    c.arc(0, 0, bankR, 0, TAU);
    c.fill();
    c.restore();

    for (let i = 0; i < 34; i++) {
      const px = Math.random() * w;
      const py = rnd(nearY - 10, h);
      c.globalAlpha = rnd(0.1, 0.34);
      c.fillStyle = '#d9ecff';
      c.beginPath();
      c.arc(px, py, rnd(0.5, 1.3), 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;

    c.globalCompositeOperation = 'lighter';
    const gx = g.cx;
    const gy = g.baseY - g.H * 0.45;
    const gr = Math.max(g.R * 2.9, g.H * 0.7);
    let glow = c.createRadialGradient(gx, gy, 0, gx, gy, gr);
    glow.addColorStop(0, 'rgba(42,170,130,0.13)');
    glow.addColorStop(0.5, 'rgba(20,90,110,0.065)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);

    c.save();
    c.translate(gx, g.groundY + 6);
    c.scale(1, 0.2);
    const fr = g.R * 4.2;
    glow = c.createRadialGradient(0, 0, 0, 0, 0, fr);
    glow.addColorStop(0, 'rgba(255,214,140,0.13)');
    glow.addColorStop(0.45, 'rgba(50,160,150,0.085)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, fr, 0, TAU);
    c.fill();
    c.restore();
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  function buildStars() {
    stars = [];
    const count = Math.round(clamp(g.w / 14, 42, 110));
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * g.w,
        y: Math.random() * g.h * 0.76,
        r: rnd(0.55, 1.75),
        base: rnd(0.34, 0.78),
        amp: rnd(0.18, 0.44),
        speed: rnd(0.5, 2.1),
        phase: Math.random() * TAU,
      });
    }
  }

  function makeFlake(kind) {
    const isBokeh = kind === 'bokeh';
    const isBack = kind === 'back';
    const base = g.isNarrow ? 0.85 : 1;
    const size = isBokeh ? rnd(11, 28) * base : isBack ? rnd(0.7, 2.0) * base : rnd(1.5, 3.7) * base;
    const scaleSpeed = isBokeh ? rnd(9, 24) : isBack ? rnd(15, 38) * (size / (1.35 * base)) : rnd(40, 90) * (size / (2.5 * base));
    return {
      x: Math.random() * (g.w + 120) - 60,
      y: Math.random() * (g.h + 80) - 40,
      size,
      speed: scaleSpeed,
      sway: isBokeh ? rnd(8, 24) : isBack ? rnd(6, 20) : rnd(12, 34),
      swaySpeed: rnd(0.35, 1.1),
      phase: Math.random() * TAU,
      alpha: isBokeh ? rnd(0.05, 0.115) : isBack ? rnd(0.22, 0.55) : rnd(0.5, 0.92),
      windFactor: isBokeh ? 0.5 : isBack ? rnd(0.3, 0.55) : rnd(0.75, 1.15),
      bokeh: isBokeh,
    };
  }

  function buildSnow() {
    snowBack = [];
    snowFront = [];
    const backCount = Math.round(clamp(g.w / 15, 36, 100));
    const frontCount = Math.round(clamp(g.w / 34, 16, 46));
    const bokehCount = Math.round(clamp(g.w / 125, 5, 12));
    for (let i = 0; i < backCount; i++) snowBack.push(makeFlake('back'));
    for (let i = 0; i < frontCount; i++) snowFront.push(makeFlake('front'));
    for (let i = 0; i < bokehCount; i++) snowFront.push(makeFlake('bokeh'));
  }

  function helixReveal(t, theta, turns) {
    const span = turns * TAU;
    const d = wrap(theta - t * span + Math.PI, TAU) - Math.PI;
    return clamp(t + d / span, 0, 1);
  }

  function buildTree() {
    const narrow = g.isNarrow;
    const R = g.R;
    treeTurns = narrow ? 6 : 7;
    const factor = clamp(g.w / 1440, 0.82, 1.12);
    const bodyCount = narrow ? 720 : Math.round(1450 * factor);
    const spiralCount = narrow ? 290 : Math.round(560 * factor);
    const ornCount = narrow ? 33 : Math.round(treeTurns * 6);
    const sizeBase = narrow ? 0.88 : 1;
    const P = [];

    for (let i = 0; i < bodyCount; i++) {
      let t = 1 - Math.pow(1 - Math.random(), 1 / 1.62);
      t = clamp(t, 0.012, 0.988);
      const cone = (1 - t) * R;
      const tierPos = (t * (narrow ? 8 : 10)) % 1;
      const tierFactor = 1.035 - 0.2 * tierPos;
      const fringe = Math.random() < 0.1;
      const radial = cone * tierFactor * (0.64 + 0.38 * Math.sqrt(Math.random())) * (fringe ? 1.08 : 1);
      const theta = Math.random() * TAU;
      const size = rnd(0.95, 2.05) * (fringe ? 1.12 : 1) * sizeBase;
      const alpha = rnd(0.6, 0.94);
      const twAmp = rnd(0.16, 0.36);
      const twSpeed = rnd(0.8, 2.8);
      const pi = pickCumulative(FOLIAGE_CUM);
      P.push({
        t: clamp(t + rnd(-0.006, 0.006), 0.008, 0.992),
        rad: radial,
        ct: Math.cos(theta),
        st: Math.sin(theta),
        size,
        alpha,
        twBase: 1 - twAmp,
        twAmp,
        twSpeed,
        phase: Math.random() * TAU,
        sp: foliageSprites[pi],
        dotCss: FOLIAGE_COLS[pi].midCss,
        glow: pi >= 7 || Math.random() < 0.26,
        revealAt: helixReveal(t, theta, treeTurns),
      });
    }

    for (let i = 0; i < spiralCount; i++) {
      const baseS = (i + Math.random()) / spiralCount;
      const t = clamp(0.018 + baseS * 0.958, 0, 1);
      const secondary = Math.random() < 0.24;
      const theta = t * treeTurns * TAU + (secondary ? Math.PI : 0) + rnd(-1, 1) * (secondary ? 0.075 : 0.14);
      const cone = (1 - t) * R;
      const rad = cone * (secondary ? 0.99 : 1.065) * rnd(0.985, 1.03);
      const size = rnd(1.0, 2.15) * (secondary ? 0.76 : 1) * (narrow ? 0.9 : 1);
      const alpha = rnd(0.72, 1.0) * (secondary ? 0.72 : 1);
      const twAmp = rnd(0.22, 0.45);
      const twSpeed = rnd(1.2, 3.1);
      const si = pickCumulative(SPIRAL_CUM);
      P.push({
        t,
        rad,
        ct: Math.cos(theta),
        st: Math.sin(theta),
        size,
        alpha,
        twBase: 1 - twAmp,
        twAmp,
        twSpeed,
        phase: Math.random() * TAU,
        sp: spiralSprites[si],
        dotCss: SPIRAL_COLS[si].lightCss,
        glow: Math.random() < 0.6,
        revealAt: helixReveal(t, theta, treeTurns),
      });
    }

    points = P.sort((a, b) => a.revealAt - b.revealAt);

    ornaments = [];
    const colorDeck = [];
    for (let i = 0; i < ornCount; i++) colorDeck.push(i % 5);
    shuffle(colorDeck);
    const typeDeck = [true, false, true, true, false];
    for (let i = 0; i < ornCount; i++) {
      const t = 0.05 + ((i + 0.5) / ornCount) * 0.9;
      const theta = t * treeTurns * TAU + (i % 2 ? 0.24 : -0.2) + rnd(-0.12, 0.12);
      const cone = (1 - t) * R;
      const rad = cone * 1.085 * rnd(0.99, 1.035);
      const isBulb = typeDeck[i % typeDeck.length];
      let size = lerp(2.65, 6.25, Math.pow(1 - t, 0.72)) * (narrow ? 0.9 : 1);
      if (!isBulb) size *= 1.22;
      ornaments.push({
        t,
        rad,
        ct: Math.cos(theta),
        st: Math.sin(theta),
        revealAt: helixReveal(t, theta, treeTurns),
        size,
        isBulb,
        colorIndex: colorDeck[i],
        blinkSpeed: rnd(1.25, 2.7),
        phase: Math.random() * TAU,
        _sx: 0,
        _sy: 0,
        _ca: 0,
        _sa: 0,
        _z: 0,
        _persp: 1,
      });
    }
  }

  function buildGifts() {
    const R = g.R;
    const unit = clamp(R * 0.52, 32, 104);
    const cx = g.cx;
    const gy = g.groundY;
    const defs = [
      { xo: -0.66, yo: -9, w: 0.48, h: 0.46, style: 'orange', delay: 0.68, lean: -0.1, phase: 0.4 },
      { xo: 1.0, yo: 3, w: 0.64, h: 0.56, style: 'purple', delay: 0.71, lean: 0.075, phase: 2.1 },
      { xo: -1.02, yo: 6, w: 0.72, h: 0.63, style: 'red', delay: 0.53, lean: -0.065, phase: 1.3 },
      { xo: 0.4, yo: 8, w: 0.78, h: 0.68, style: 'blue', delay: 0.62, lean: 0.04, phase: 3.4 },
      { xo: -0.25, yo: 15, w: 0.96, h: 0.8, style: 'green', delay: 0.58, lean: -0.02, phase: 4.3 },
    ];
    gifts = defs.map((d) => {
      const style = GIFT_STYLES[d.style];
      return {
        x: cx + d.xo * R,
        baseY: gy + d.yo * (unit / 84),
        w: d.w * unit,
        h: d.h * unit,
        style,
        delay: d.delay,
        lean: d.lean,
        phase: d.phase,
        appear: 0,
        angle: 0,
        angleVel: 0,
        hoverT: 0,
        wasHovered: false,
        hop: 0,
        sparkCols: [GOLD_COL, WHITE_COL, makeColorInfo(hexToRgb(style.ribbonLight), `gift-ribbon-${d.style}`)],
      };
    });
  }

  function cancelDrag() {
    drag.active = false;
    drag.mode = null;
    drag.gift = null;
    drag.id = -1;
    drag.moved = false;
    drag.vel = 0;
    canvas.classList.remove('is-dragging');
  }

  function setupScene() {
    computeLayout();
    canvas.width = Math.max(1, Math.round(g.w * g.dpr));
    canvas.height = Math.max(1, Math.round(g.h * g.dpr));
    cancelDrag();
    buildBackground();
    buildStars();
    buildSnow();
    buildTree();
    buildGifts();
    sparks = [];
    rockets = [];
    bursts = [];
    hoveredGift = null;
    hoverActive = false;
    canvas.style.cursor = 'default';
  }

  function giftAtPoint(px, py) {
    for (let i = gifts.length - 1; i >= 0; i--) {
      const gf = gifts[i];
      if (gf.appear < 0.45) continue;
      const top = gf.baseY - gf.h * 1.42;
      const half = gf.w * 0.62 + 7;
      if (Math.abs(px - gf.x) <= half && py >= top && py <= gf.baseY + 8) return gf;
    }
    return null;
  }

  function isPointOnTree(px, py) {
    if (drawProgress < 0.03) return false;
    const starDist = Math.hypot(px - g.cx, py - g.starY);
    if (starDist <= g.starR * 2.2) return true;
    if (py < g.topY - g.starR * 0.5 || py > g.frontBaseY + g.R * 0.18) return false;
    const tn = clamp((py - g.topY) / (g.frontBaseY - g.topY), 0, 1);
    const halfW = Math.pow(tn, 0.9) * g.R * 1.4 + 16;
    return Math.abs(px - g.cx) <= halfW;
  }

  function spawnSpark(x, y, vx, vy, life, size, col, gravity = 80, dragK = 2) {
    if (sparks.length > 1200) sparks.splice(0, sparks.length - 1100);
    sparks.push({
      x,
      y,
      px: x,
      py: y,
      vx,
      vy,
      life,
      maxLife: life,
      size,
      col,
      sprite: getHalo(col),
      gravity,
      drag: dragK,
      flicker: rnd(10, 24),
      phase: Math.random() * TAU,
    });
  }

  function explode(x, y, palette, scale) {
    const count = Math.round((g.isNarrow ? 54 : 80) * scale * rnd(0.92, 1.12));
    const primary = palette[(Math.random() * palette.length) | 0];
    let secondary = palette[(Math.random() * palette.length) | 0];
    if (secondary === primary) secondary = palette[(palette.indexOf(primary) + 2) % palette.length];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * TAU + rnd(-0.12, 0.12);
      const slow = i % 3 === 0;
      const speed = (slow ? rnd(42, 145) : rnd(118, 280)) * scale * (g.isNarrow ? 0.86 : 1);
      const roll = Math.random();
      const col = roll < 0.36 ? primary : roll < 0.64 ? secondary : roll < 0.9 ? palette[(Math.random() * palette.length) | 0] : roll < 0.95 ? GOLD_COL : WHITE_COL;
      const life = slow ? rnd(1.15, 1.9) : rnd(0.85, 1.45);
      spawnSpark(
        x + Math.cos(angle) * rnd(0, 4),
        y + Math.sin(angle) * rnd(0, 4),
        Math.cos(angle) * speed + rnd(-14, 14),
        Math.sin(angle) * speed + rnd(-14, 14),
        life,
        rnd(1.8, 3.3) * (g.isNarrow ? 0.86 : 1) * Math.sqrt(scale),
        col,
        48,
        1.35
      );
    }
    for (let i = 0; i < 16; i++) {
      const angle = Math.random() * TAU;
      const speed = rnd(20, 96) * scale;
      spawnSpark(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        rnd(0.6, 1.25),
        rnd(1.4, 2.6) * (g.isNarrow ? 0.86 : 1),
        i % 2 ? WHITE_COL : GOLD_COL,
        30,
        2.1
      );
    }
    bursts.push({ type: 'flash', x, y, age: 0, life: 0.42, r0: 8, r1: 82 * scale, col: primary });
  }

  function launchFirework(tx, ty) {
    const cols = FX_PALETTES[lightMode];
    const cxp = clamp(tx, 34, g.w - 34);
    const cyp = clamp(ty, Math.max(46, g.topY - 30), Math.min(g.h - 110, g.frontBaseY + 6));
    const sx = g.cx + (Math.random() < 0.5 ? -1 : 1) * g.R * rnd(0.35, 0.9);
    const sy = g.groundY - 2;
    const dist = Math.hypot(cxp - sx, cyp - sy);
    const mx = (sx + cxp) * 0.5 + rnd(-1, 1) * Math.min(60, dist * 0.15);
    const my = Math.min(sy, cyp) - dist * 0.22 - 12;
    if (rockets.length > 8) rockets.shift();
    rockets.push({
      sx,
      sy,
      tx: cxp,
      ty: cyp,
      cx: mx,
      cy: my,
      x: sx,
      y: sy,
      px: sx,
      py: sy,
      angle: -Math.PI / 2,
      t: 0,
      dur: clamp(dist / 720, 0.28, 0.52),
      cols,
      scale: rnd(0.8, 1.02) * (g.isNarrow ? 0.88 : 1),
      trailCol: Math.random() < 0.55 ? GOLD_COL : cols[0],
      trailAcc: 0,
    });
  }

  function triggerStarBurst() {
    const x = g.cx;
    const y = g.starY;
    const sr = g.starR;
    bursts.push({ type: 'flash', x, y, age: 0, life: 0.7, r0: sr * 0.5, r1: sr * 9, col: GOLD_COL });
    bursts.push({ type: 'ring', x, y, age: 0, life: 0.85, r0: sr * 0.6, r1: sr * 6.2, col: GOLD_COL });
    bursts.push({ type: 'ring', x, y, age: 0, life: 1.1, r0: sr * 0.4, r1: sr * 8.5, col: WHITE_COL });
    const n = g.isNarrow ? 40 : 64;
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * TAU + rnd(-0.16, 0.16);
      const speed = rnd(70, 285) * (g.isNarrow ? 0.82 : 1) * (i % 3 === 0 ? 1.2 : 0.8);
      const col = i % 4 === 0 ? WHITE_COL : i % 3 === 0 ? AMBER_COL : GOLD_COL;
      spawnSpark(
        x + Math.cos(angle) * sr * 0.3,
        y + Math.sin(angle) * sr * 0.3,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - rnd(0, 25),
        rnd(0.65, 1.5),
        rnd(1.25, 2.8) * (g.isNarrow ? 0.85 : 1),
        col,
        70,
        2.0
      );
    }
  }

  function handleTreeClick(px, py) {
    if (!isPointOnTree(px, py)) return;
    lightMode = (lightMode + 1) % MODES.length;
    modePulse = 1;
    applyModeUI(true);
    showToast(`Chế độ đèn: ${MODES[lightMode].name}`);
    launchFirework(px, py);
  }

  function handleGiftClick(gf) {
    gf.angleVel += (Math.random() < 0.5 ? -1 : 1) * 3.6;
    gf.hop = 1;
    const bx = gf.x;
    const by = gf.baseY - gf.h * 1.22;
    for (let i = 0; i < 14; i++) {
      const a = -Math.PI / 2 + rnd(-1.1, 1.1);
      const sp = rnd(42, 135) * (g.isNarrow ? 0.85 : 1);
      spawnSpark(
        bx + rnd(-gf.w * 0.3, gf.w * 0.3),
        by + rnd(-8, 8),
        Math.cos(a) * sp,
        Math.sin(a) * sp,
        rnd(0.45, 0.88),
        rnd(1.2, 2.2),
        i % 3 === 0 ? gf.sparkCols[2] : i % 3 === 1 ? GOLD_COL : WHITE_COL,
        130,
        2.3
      );
    }
    bursts.push({ type: 'flash', x: bx, y: by, age: 0, life: 0.28, r0: 4, r1: 46, col: GOLD_COL });
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (drag.active) return;
    const x = e.clientX;
    const y = e.clientY;
    const gf = giftAtPoint(x, y);
    drag.active = true;
    drag.id = e.pointerId;
    drag.mode = gf ? 'gift' : 'orbit';
    drag.gift = gf || null;
    drag.startX = x;
    drag.startY = y;
    drag.lastX = x;
    drag.lastY = y;
    drag.lastT = performance.now();
    drag.moved = false;
    drag.vel = 0;
    hoverX = x;
    hoverY = y;
    hoverActive = false;
    hoveredGift = gf || null;
    if (!gf) resumeDelay = 0;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      void err;
    }
  }

  function onPointerMove(e) {
    const x = e.clientX;
    const y = e.clientY;
    hoverX = x;
    hoverY = y;
    if (drag.active && e.pointerId === drag.id) {
      const now = performance.now();
      const dx = x - drag.lastX;
      const totalDx = x - drag.startX;
      const totalDy = y - drag.startY;
      if (!drag.moved && Math.hypot(totalDx, totalDy) > 6) drag.moved = true;
      if (drag.mode === 'orbit') {
        if (drag.moved) canvas.classList.add('is-dragging');
        rotation -= dx * ROT_PER_PX;
        const dtm = Math.max(8, now - drag.lastT) / 1000;
        const instVel = clamp((-dx * ROT_PER_PX) / dtm, -7.5, 7.5);
        drag.vel = lerp(drag.vel, instVel, 0.42);
      }
      drag.lastX = x;
      drag.lastY = y;
      drag.lastT = now;
      return;
    }
    if (e.pointerType === 'touch' || e.pointerType === 'pen') {
      hoverActive = false;
      return;
    }
    hoverActive = true;
    const gf = giftAtPoint(x, y);
    if (gf !== hoveredGift) {
      hoveredGift = gf;
      if (gf) gf.angleVel += (gf.lean >= 0 ? 1 : -1) * 1.9;
    }
    canvas.style.cursor = gf ? 'pointer' : isPointOnTree(x, y) ? 'grab' : 'default';
  }

  function onPointerUp(e) {
    if (!drag.active || e.pointerId !== drag.id) return;
    const mode = drag.mode;
    const wasMoved = drag.moved;
    const gf = drag.gift;
    const idle = performance.now() - drag.lastT;
    if (mode === 'orbit') {
      canvas.classList.remove('is-dragging');
      if (wasMoved) {
        angularVelocity = idle < 90 ? clamp(drag.vel, -7.5, 7.5) : 0;
        resumeDelay = autoRotate ? 1.6 : 0;
      } else {
        if (!autoRotate) angularVelocity = 0;
        resumeDelay = 0;
        handleTreeClick(e.clientX, e.clientY);
      }
    } else if (mode === 'gift' && gf) {
      if (!wasMoved) handleGiftClick(gf);
    }
    drag.active = false;
    drag.mode = null;
    drag.gift = null;
    drag.id = -1;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      void err;
    }
    hoverX = e.clientX;
    hoverY = e.clientY;
    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
    hoverActive = !isTouch && !g.coarse;
    const nextGift = hoverActive ? giftAtPoint(e.clientX, e.clientY) : null;
    hoveredGift = nextGift;
    canvas.style.cursor = nextGift ? 'pointer' : hoverActive && isPointOnTree(e.clientX, e.clientY) ? 'grab' : 'default';
  }

  function onPointerCancel(e) {
    if (!drag.active || e.pointerId !== drag.id) return;
    cancelDrag();
    hoverActive = false;
    hoveredGift = null;
    canvas.style.cursor = 'default';
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      void err;
    }
  }

  function onPointerLeave() {
    if (drag.active) return;
    hoverActive = false;
    hoveredGift = null;
    canvas.style.cursor = 'default';
  }

  let toastTimer = 0;

  function showToast(message, duration = 2100) {
    if (!message) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), duration);
  }

  function applyModeUI(bump) {
    const mode = MODES[lightMode];
    modeName.textContent = mode.name;
    modeBadge.style.setProperty('--mode-color', mode.accent);
    if (bump) {
      modeBadge.classList.remove('is-bump');
      void modeBadge.offsetWidth;
      modeBadge.classList.add('is-bump');
    }
  }

  function replayDrawing() {
    drawElapsed = 0;
    drawProgress = 0;
    starBurstDone = false;
    sparks = [];
    rockets = [];
    bursts = [];
    for (const gf of gifts) {
      gf.angle = 0;
      gf.angleVel = 0;
      gf.hop = 0;
      gf.wasHovered = false;
      gf.appear = 0;
    }
    if (hoveredGift) hoveredGift.hoverT = 0;
    hoveredGift = null;
    showToast('Đang vẽ lại cây thông...');
  }

  let musicOn = true;
  let musicBlocked = true;
  let audioFadeRaf = 0;
  let gestureFallbackArmed = false;

  function updateMusicUI() {
    const playing = musicOn && !musicBlocked;
    musicBtn.classList.toggle('is-playing', playing);
    musicBtn.setAttribute('aria-pressed', String(playing));
    musicBtn.setAttribute('aria-label', playing ? 'Tắt nhạc nền Giáng sinh' : 'Bật nhạc nền Giáng sinh');
    musicTip.textContent = playing ? 'Tắt nhạc' : 'Bật nhạc';
  }

  function fadeAudio(targetVol, duration, done) {
    if (audioFadeRaf) cancelAnimationFrame(audioFadeRaf);
    const from = audio.volume;
    const start = performance.now();
    const step = (now) => {
      const k = clamp((now - start) / duration, 0, 1);
      const eased = k * k * (3 - 2 * k);
      audio.volume = clamp(lerp(from, targetVol, eased), 0, 1);
      if (k < 1) {
        audioFadeRaf = requestAnimationFrame(step);
      } else {
        audioFadeRaf = 0;
        if (done) done();
      }
    };
    audioFadeRaf = requestAnimationFrame(step);
  }

  async function startMusicPlayback() {
    try {
      if (audio.paused) audio.volume = 0;
      await audio.play();
      if (!musicOn) {
        audio.pause();
        return;
      }
      musicBlocked = false;
      updateMusicUI();
      fadeAudio(MUSIC_VOLUME, 900);
      showToast('Giai điệu Giáng sinh đang vang lên');
    } catch (err) {
      void err;
      musicOn = false;
      musicBlocked = false;
      updateMusicUI();
      showToast('Không thể phát nhạc. Hãy thử lại nhé!');
    }
  }

  async function toggleMusic() {
    clearGestureFallback();
    const playing = musicOn && !musicBlocked && !audio.paused;
    if (playing) {
      musicOn = false;
      updateMusicUI();
      fadeAudio(0, 380, () => {
        if (!musicOn) audio.pause();
      });
      return;
    }
    musicOn = true;
    musicBlocked = false;
    updateMusicUI();
    await startMusicPlayback();
  }

  function onGestureUnlock(e) {
    if (e.target && e.target.closest && e.target.closest('#musicBtn')) return;
    if (e.type === 'keydown' && e.code === 'KeyM') return;
    clearGestureFallback();
    if (!introDone || !musicOn || !audio.paused) return;
    startInitialMusic();
  }

  function clearGestureFallback() {
    if (!gestureFallbackArmed) return;
    gestureFallbackArmed = false;
    document.removeEventListener('pointerdown', onGestureUnlock, true);
    document.removeEventListener('keydown', onGestureUnlock, true);
  }

  function armGestureFallback() {
    if (gestureFallbackArmed) return;
    gestureFallbackArmed = true;
    document.addEventListener('pointerdown', onGestureUnlock, true);
    document.addEventListener('keydown', onGestureUnlock, true);
  }

  function startInitialMusic() {
    if (!introDone || !musicOn || !audio.paused) return;
    audio.play().then(() => {
      if (!musicOn) {
        audio.pause();
        return;
      }
      musicBlocked = false;
      updateMusicUI();
      fadeAudio(MUSIC_VOLUME, 900);
    }).catch(() => {
      musicBlocked = true;
      updateMusicUI();
      armGestureFallback();
    });
  }

  function startScene() {
    if (introDone) return;
    introDone = true;
    document.body.classList.remove('is-intro');
    if (intro) {
      intro.setAttribute('aria-hidden', 'true');
      intro.remove();
    }
    drawElapsed = 0;
    drawProgress = 0;
    lastFrame = performance.now();
    startInitialMusic();
  }

  function syncRotateUI() {
    rotateBtn.classList.toggle('is-active', autoRotate);
    rotateBtn.classList.toggle('is-paused', !autoRotate);
    rotateBtn.setAttribute('aria-label', autoRotate ? 'Tạm dừng xoay tự động' : 'Tiếp tục xoay tự động');
    rotateTip.textContent = autoRotate ? 'Tạm dừng xoay' : 'Tiếp tục xoay';
  }

  function setAutoRotate(on, announce = true) {
    autoRotate = on;
    if (on) {
      resumeDelay = 0;
      if (Math.abs(angularVelocity) < 0.03) angularVelocity = 0.06;
    }
    syncRotateUI();
    if (announce) showToast(on ? 'Cây thông tiếp tục xoay' : 'Đã tạm dừng xoay');
  }

  function toggleAutoRotate() {
    setAutoRotate(!autoRotate);
  }

  function buildHint() {
    const touch = coarseQuery.matches;
    const mouseIcon =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3.5" width="10" height="17" rx="5"/><path d="M12 7.5V11"/></svg>';
    const handIcon =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 11.5V6a1.5 1.5 0 0 1 3 0v4"/><path d="M11 10a1.5 1.5 0 0 1 3 0v1"/><path d="M14 11a1.5 1.5 0 0 1 3 0v4.2a5 5 0 0 1-5 5h-1.1a5 5 0 0 1-3.9-1.9l-2.6-3.4a1.5 1.5 0 0 1 2.3-1.9L8 14.5"/></svg>';
    const sparkIcon =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z"/></svg>';
    if (touch) {
      hint.innerHTML = `<span class="hint__item">${handIcon}Kéo để xoay cây</span><span class="hint__sep">·</span><span class="hint__item">${sparkIcon}Chạm cây bắn pháo hoa</span>`;
    } else {
      hint.innerHTML = `<span class="hint__item">${mouseIcon}Kéo để xoay</span><span class="hint__sep">·</span><span class="hint__item hint__item--hover">Rê chuột lên tán cây để hạt sáng lấp lánh</span><span class="hint__sep hint__sep--hover">·</span><span class="hint__item">Nhấp vào cây để bắn pháo hoa &amp; đổi đèn</span>`;
    }
  }

  function updateDraw(dt) {
    if (!introDone) return;
    drawElapsed += dt;
    drawProgress = Math.min(1, drawElapsed / DRAW_DURATION);
    if (!starBurstDone && drawElapsed >= DRAW_DURATION) {
      starBurstDone = true;
      triggerStarBurst();
    }
    modePulse = Math.max(0, modePulse - dt * 2.2);
  }

  function updateRotation(dt) {
    if (drag.active && drag.mode === 'orbit') {
      rotationCos = Math.cos(rotation);
      rotationSin = Math.sin(rotation);
      return;
    }
    rotation += angularVelocity * dt;
    if (resumeDelay > 0) {
      resumeDelay = Math.max(0, resumeDelay - dt);
      angularVelocity *= Math.exp(-2.0 * dt);
    } else if (autoRotate) {
      angularVelocity += (AUTO_SPEED - angularVelocity) * (1 - Math.exp(-2.4 * dt));
    } else {
      angularVelocity *= Math.exp(-4.2 * dt);
      if (Math.abs(angularVelocity) < 0.0005) angularVelocity = 0;
    }
    rotationCos = Math.cos(rotation);
    rotationSin = Math.sin(rotation);
  }

  function updateSnow(dt) {
    const wind = 12 + 10 * Math.sin(time * 0.23) + 4 * Math.sin(time * 0.71);
    const margin = 70;
    for (let layer = 0; layer < 2; layer++) {
      const list = layer === 0 ? snowBack : snowFront;
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        f.x += wind * f.windFactor * dt;
        f.y += f.speed * dt;
        if (f.y > g.h + 50) {
          f.y = -50 - Math.random() * 60;
          f.x = Math.random() * (g.w + 120) - 60;
        }
        if (f.x > g.w + margin) f.x = -margin;
        else if (f.x < -margin) f.x = g.w + margin;
      }
    }
  }

  function updateGifts(dt) {
    for (let i = 0; i < gifts.length; i++) {
      const gf = gifts[i];
      gf.appear = smoothstep(gf.delay, gf.delay + 0.2, drawProgress);
      const isHov = gf === hoveredGift && !drag.active;
      if (isHov && !gf.wasHovered && gf.appear > 0.55) {
        gf.angleVel += (gf.lean >= 0 ? 1 : -1) * 1.9;
      }
      gf.wasHovered = isHov;
      gf.angleVel += (-150 * gf.angle - 9.5 * gf.angleVel) * dt;
      gf.angle += gf.angleVel * dt;
      gf.hoverT += ((isHov ? 1 : 0) - gf.hoverT) * (1 - Math.exp(-10 * dt));
      if (gf.hop > 0) gf.hop = Math.max(0, gf.hop - dt * 2.25);
    }
  }

  function updateRockets(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const k = clamp(r.t / r.dur, 0, 1);
      const e = 1 - Math.pow(1 - k, 2.2);
      const q = 1 - e;
      r.px = r.x;
      r.py = r.y;
      r.x = q * q * r.sx + 2 * q * e * r.cx + e * e * r.tx;
      r.y = q * q * r.sy + 2 * q * e * r.cy + e * e * r.ty;
      const dx = r.x - r.px;
      const dy = r.y - r.py;
      if (dx !== 0 || dy !== 0) r.angle = Math.atan2(dy, dx);
      r.trailAcc += dt;
      while (r.trailAcc >= 0.016) {
        r.trailAcc -= 0.016;
        const back = Math.random();
        spawnSpark(
          r.x - dx * back * 1.2 + rnd(-1.5, 1.5),
          r.y - dy * back * 1.2 + rnd(-1.5, 1.5),
          rnd(-16, 16) - dx * 6,
          rnd(-6, 26) - dy * 2,
          rnd(0.22, 0.42),
          rnd(1.0, 1.7),
          Math.random() < 0.6 ? AMBER_COL : r.trailCol,
          22,
          2.6
        );
      }
      if (k >= 1) {
        explode(r.x, r.y, r.cols, r.scale);
        rockets.splice(i, 1);
      }
    }
  }

  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        sparks[i] = sparks[sparks.length - 1];
        sparks.pop();
        continue;
      }
      const dragF = Math.exp(-s.drag * dt);
      s.vx *= dragF;
      s.vy = s.vy * dragF + s.gravity * dt;
      s.px = s.x;
      s.py = s.y;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      bursts[i].age += dt;
      if (bursts[i].age >= bursts[i].life) {
        bursts[i] = bursts[bursts.length - 1];
        bursts.pop();
      }
    }
  }

  function drawSkyStars() {
    const halo = getHalo(STAR_COL);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#e8f2ff';
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = clamp(s.base + s.amp * Math.sin(time * s.speed + s.phase), 0.05, 1);
      ctx.globalAlpha = tw;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
      if (s.r > 1.35) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = tw * 0.5;
        const d = s.r * 10;
        ctx.drawImage(halo, s.x - d * 0.5, s.y - d * 0.5, d, d);
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawSnowLayer(list) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#eaf4ff';
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.bokeh) continue;
      const x = f.x + Math.sin(time * f.swaySpeed + f.phase) * f.sway;
      ctx.globalAlpha = f.alpha;
      ctx.beginPath();
      ctx.arc(x, f.y, f.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBokeh() {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < snowFront.length; i++) {
      const f = snowFront[i];
      if (!f.bokeh) continue;
      const x = f.x + Math.sin(time * f.swaySpeed + f.phase) * f.sway;
      ctx.globalAlpha = f.alpha * (0.85 + 0.15 * Math.sin(time * 0.7 + f.phase));
      ctx.drawImage(softSprite, x - f.size, f.y - f.size, f.size * 2, f.size * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawHelixHead(p) {
    const steps = 18;
    const start = Math.max(0, p - 0.09);
    const trailSprite = spiralSprites[0];
    const headSprite = spiralSprites[1];
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const s = lerp(start, p, k);
      const ang = s * treeTurns * TAU + rotation;
      const rad = Math.max(0.5, (1 - s) * g.R * 1.08);
      const z = rad * Math.sin(ang);
      const persp = g.camDist / (g.camDist - z);
      const x = g.cx + rad * Math.cos(ang) * persp;
      const y = g.pivotY + (g.baseY - s * g.H - g.pivotY) * persp;
      const size = (10 + 52 * k * k) * (g.isNarrow ? 0.85 : 1);
      ctx.globalAlpha = 0.06 + 0.45 * k * k;
      ctx.drawImage(trailSprite, x - size * 0.5, y - size * 0.5, size, size);
    }
    const s = p;
    const ang = s * treeTurns * TAU + rotation;
    const rad = Math.max(0.5, (1 - s) * g.R * 1.08);
    const z = rad * Math.sin(ang);
    const persp = g.camDist / (g.camDist - z);
    const hx = g.cx + rad * Math.cos(ang) * persp;
    const hy = g.pivotY + (g.baseY - s * g.H - g.pivotY) * persp;
    const hd = (g.isNarrow ? 60 : 86) * (0.82 + 0.18 * Math.sin(time * 16));
    ctx.globalAlpha = 0.95;
    ctx.drawImage(headSprite, hx - hd * 0.5, hy - hd * 0.5, hd, hd);
    ctx.globalAlpha = 1;
  }

  function drawOrnaments(cosR, sinR) {
    const mode = MODES[lightMode];
    for (let i = 0; i < ornaments.length; i++) {
      const o = ornaments[i];
      const ca = o.ct * cosR - o.st * sinR;
      const sa = o.st * cosR + o.ct * sinR;
      const z = o.rad * sa;
      const persp = g.camDist / (g.camDist - z);
      o._ca = ca;
      o._sa = sa;
      o._z = z;
      o._sx = g.cx + o.rad * ca * persp;
      o._sy = g.pivotY + (g.baseY - o.t * g.H - g.pivotY) * persp;
      o._persp = persp;
    }
    ornaments.sort((a, b) => a._z - b._z);

    for (let i = 0; i < ornaments.length; i++) {
      const o = ornaments[i];
      if (drawProgress < o.revealAt) continue;
      const u = drawProgress >= 1 ? 1 : clamp((drawProgress - o.revealAt) / 0.055, 0, 1);
      if (u <= 0) continue;
      const sa = o._sa;
      const ca = o._ca;
      const front = 0.5 + 0.5 * sa;
      let px = o._sx;
      let py = o._sy;
      if (u < 1) {
        const rad2 = o.rad + 24;
        const z2 = rad2 * sa;
        const persp2 = g.camDist / (g.camDist - z2);
        const wave = Math.sin(Math.PI * u);
        px += (g.cx + rad2 * ca * persp2 - o._sx) * wave;
        py += (g.pivotY + (g.baseY - o.t * g.H - g.pivotY) * persp2 - o._sy) * wave;
      }
      let hb = 0;
      if (hoverActive) {
        const hdx = px - hoverX;
        const hdy = py - hoverY;
        const hd2 = hdx * hdx + hdy * hdy;
        if (hd2 < hoverRadiusSq) hb = 1 - Math.sqrt(hd2) / hoverRadius;
      }
      const pop = easeOutBack(u);
      const revealAlpha = Math.min(1, u * 2.4);
      const bodyDepth = 0.58 + 0.42 * front;
      const scale = pop * o._persp * (0.76 + 0.26 * front) * (1 + hb * 0.14 + modePulse * 0.12);
      const r = o.size * scale;
      if (r <= 0.15) continue;
      const col = ornamentColor(mode, o.colorIndex);
      const blinkPhase = time * o.blinkSpeed + o.phase;
      const blink = o.isBulb ? 0.55 + 0.45 * Math.sin(blinkPhase) : 0.88 + 0.12 * Math.sin(blinkPhase);
      const halo = getHalo(col);

      if (o.isBulb) {
        const haloR = r * (4.3 + 2.2 * blink);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp((0.28 + 0.5 * blink) * revealAlpha * bodyDepth * (1 + hb * 0.55 + modePulse * 0.75), 0, 1);
        ctx.drawImage(halo, px - haloR, py - haloR, haloR * 2, haloR * 2);
        ctx.globalAlpha = clamp((0.55 + 0.45 * blink) * revealAlpha * (0.6 + 0.4 * front), 0, 1);
        ctx.fillStyle = col.lightCss;
        ctx.beginPath();
        ctx.arc(px, py, r * 0.62, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.3, 0, TAU);
        ctx.fill();
        const glint = Math.max(0, (blink - 0.42) / 0.58);
        if (glint > 0.02) {
          const len = r * (1.25 + glint * 1.65);
          ctx.globalAlpha = clamp(glint * 0.82 * revealAlpha * (0.55 + 0.45 * front), 0, 1);
          ctx.strokeStyle = 'rgba(255,252,240,0.95)';
          ctx.lineWidth = Math.max(0.7, r * 0.15);
          ctx.beginPath();
          ctx.moveTo(px - len, py);
          ctx.lineTo(px + len, py);
          ctx.moveTo(px, py - len);
          ctx.lineTo(px, py + len);
          ctx.stroke();
        }
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = clamp(0.24 * revealAlpha * bodyDepth * (1 + hb * 0.5 + modePulse * 0.6), 0, 1);
        const haloR = r * 3.1;
        ctx.drawImage(halo, px - haloR, py - haloR, haloR * 2, haloR * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = clamp(revealAlpha * (0.86 + 0.14 * blink) * (0.72 + 0.28 * front), 0, 1);
        const half = r * (48 / 44);
        ctx.drawImage(getBallSprite(col), px - half, py - half, half * 2, half * 2);
      }
    }
  }

  function drawTree() {
    if (drawProgress <= 0) return;
    const cosR = rotationCos;
    const sinR = rotationSin;
    const camDist = g.camDist;
    const cx = g.cx;
    const pivotY = g.pivotY;
    const baseY = g.baseY;
    const H = g.H;

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.revealAt > drawProgress) break;
      const u = drawProgress >= 1 ? 1 : (drawProgress - p.revealAt) / 0.035;
      if (u <= 0) continue;
      const ca = p.ct * cosR - p.st * sinR;
      const sa = p.st * cosR + p.ct * sinR;
      const z = p.rad * sa;
      const persp = camDist / (camDist - z);
      let sx = cx + p.rad * ca * persp;
      let sy = pivotY + (baseY - p.t * H - pivotY) * persp;
      const front = 0.5 + 0.5 * sa;
      let tw = p.twBase + p.twAmp * Math.sin(time * p.twSpeed + p.phase);
      let boost = 0;
      if (hoverActive) {
        const dx = sx - hoverX;
        const dy = sy - hoverY;
        const d2 = dx * dx + dy * dy;
        if (d2 < hoverRadiusSq) {
          const dist = Math.sqrt(d2);
          let nx;
          let ny;
          if (dist > 0.8) {
            nx = dx / dist;
            ny = dy / dist;
          } else {
            nx = Math.cos(p.phase);
            ny = Math.sin(p.phase);
          }
          const f = 1 - dist / hoverRadius;
          const f2 = f * f;
          sx += nx * f2 * hoverScatter;
          sy += ny * f2 * hoverScatter;
          boost = f;
          tw += f * 0.55;
        }
      }
      const twc = clamp(tw, 0.08, 1.9);
      const cu = u >= 1 ? 1 : Math.min(1, u);
      const pop = cu < 1 ? 1 + Math.sin(Math.PI * cu) * 0.8 : 1;
      const depthAlpha = 0.15 + 0.85 * Math.pow(front, 1.25);
      const alpha = p.alpha * cu * depthAlpha * twc * (1 + boost * 0.85);
      if (alpha < 0.012) continue;
      const d = p.size * 4.3 * persp * (0.8 + 0.26 * front) * pop;
      if (p.glow) {
        const gd = d * (1.2 + boost * 0.15);
        ctx.globalAlpha = alpha > 1 ? 1 : alpha;
        ctx.drawImage(p.sp, sx - gd * 0.5, sy - gd * 0.5, gd, gd);
      }
      const half = Math.max(0.6, p.size * 0.58 * persp * (0.8 + 0.3 * front) * pop);
      ctx.globalAlpha = alpha > 1 ? 1 : Math.min(1, alpha * 1.12);
      ctx.fillStyle = p.dotCss;
      ctx.fillRect(sx - half, sy - half, half * 2, half * 2);
    }
    ctx.globalAlpha = 1;

    if (drawProgress < 1) drawHelixHead(drawProgress);
    drawOrnaments(cosR, sinR);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawBowLoop(dir, bowR, bowY, st) {
    ctx.save();
    ctx.scale(dir, 1);
    ctx.beginPath();
    ctx.moveTo(0, bowY);
    ctx.bezierCurveTo(bowR * 0.35, bowY - bowR * 1.3, bowR * 1.75, bowY - bowR * 1.25, bowR * 1.38, bowY - bowR * 0.34);
    ctx.bezierCurveTo(bowR * 1.18, bowY + bowR * 0.26, bowR * 0.38, bowY + bowR * 0.6, 0, bowY);
    ctx.closePath();
    const bg = ctx.createLinearGradient(0, bowY - bowR, bowR * 1.5, bowY + bowR * 0.4);
    bg.addColorStop(0, st.ribbonLight);
    bg.addColorStop(0.5, st.ribbon);
    bg.addColorStop(1, st.ribbonDark);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = Math.max(0.8, bowR * 0.08);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bowR * 0.2, bowY - bowR * 0.05);
    ctx.quadraticCurveTo(bowR * 0.8, bowY - bowR * 0.95, bowR * 1.25, bowY - bowR * 0.55);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(1, bowR * 0.13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bowR * 0.28, bowY + bowR * 0.05);
    ctx.quadraticCurveTo(bowR * 0.75, bowY - bowR * 0.3, bowR * 0.95, bowY - bowR * 0.26);
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = Math.max(0.8, bowR * 0.09);
    ctx.stroke();
    ctx.restore();
  }

  function drawGift(gf) {
    const appear = gf.appear;
    if (appear <= 0.001) return;
    const pop = Math.max(0, easeOutBack(appear));
    const hopWave = Math.sin(gf.hop * Math.PI);
    const lift = -gf.hoverT * gf.h * 0.055 - hopWave * gf.h * 0.2;
    const scale = pop * (1 + gf.hoverT * 0.04 + hopWave * 0.045);
    const hoverWiggle = gf === hoveredGift ? Math.sin(time * 11 + gf.phase) * 0.018 * gf.hoverT : 0;
    const angle = gf.lean + gf.angle + Math.sin(time * 1.25 + gf.phase) * 0.011 + hoverWiggle;
    const alpha = clamp(appear * 1.8, 0, 1);
    const st = gf.style;
    const w = gf.w;
    const h = gf.h;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha * 0.55;
    ctx.fillStyle = 'rgba(0, 4, 14, 0.75)';
    ctx.beginPath();
    ctx.ellipse(gf.x + 2, gf.baseY + 3, w * (0.58 + gf.hoverT * 0.03), Math.max(4, h * 0.12), 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(gf.x, gf.baseY + lift);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    const lidH = h * 0.23;
    const lidW = w * 1.09;
    const lidTop = -h - lidH * 0.52;
    const lidBottom = lidTop + lidH;
    const bowR = lidH * 0.9;
    const bodyR = Math.min(5, w * 0.06);

    let grd = ctx.createLinearGradient(-w * 0.45, -h, w * 0.45, 0);
    grd.addColorStop(0, st.light);
    grd.addColorStop(0.38, st.base);
    grd.addColorStop(1, st.dark);
    ctx.fillStyle = grd;
    rr(ctx, -w / 2, -h, w, h, bodyR);
    ctx.fill();

    grd = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0.16)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0)');
    grd.addColorStop(0.62, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = grd;
    rr(ctx, -w / 2, -h, w, h, bodyR);
    ctx.fill();

    const bandY = -h * 0.62;
    const bandH = h * 0.16;
    grd = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
    grd.addColorStop(0, st.ribbonLight);
    grd.addColorStop(0.45, st.ribbon);
    grd.addColorStop(1, st.ribbonDark);
    ctx.fillStyle = grd;
    ctx.fillRect(-w / 2, bandY, w, bandH);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(-w / 2, bandY + bandH - 1.5, w, 1.5);

    const ribW = w * 0.16;
    grd = ctx.createLinearGradient(-ribW / 2, 0, ribW / 2, 0);
    grd.addColorStop(0, st.ribbonDark);
    grd.addColorStop(0.35, st.ribbon);
    grd.addColorStop(0.62, st.ribbonLight);
    grd.addColorStop(1, st.ribbon);
    ctx.fillStyle = grd;
    ctx.fillRect(-ribW / 2, -h, ribW, h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-w / 2, lidBottom - 1, w, Math.max(2, h * 0.035));

    grd = ctx.createLinearGradient(0, lidTop, 0, lidBottom);
    grd.addColorStop(0, st.light);
    grd.addColorStop(0.5, st.base);
    grd.addColorStop(1, st.dark);
    ctx.fillStyle = grd;
    rr(ctx, -lidW / 2, lidTop, lidW, lidH, Math.min(5, h * 0.07));
    ctx.fill();

    grd = ctx.createLinearGradient(0, lidTop, 0, lidBottom);
    grd.addColorStop(0, 'rgba(255,255,255,0.34)');
    grd.addColorStop(0.35, 'rgba(255,255,255,0.04)');
    grd.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grd;
    rr(ctx, -lidW / 2, lidTop, lidW, lidH, Math.min(5, h * 0.07));
    ctx.fill();

    grd = ctx.createLinearGradient(-ribW / 2, 0, ribW / 2, 0);
    grd.addColorStop(0, st.ribbonDark);
    grd.addColorStop(0.35, st.ribbon);
    grd.addColorStop(0.62, st.ribbonLight);
    grd.addColorStop(1, st.ribbon);
    ctx.fillStyle = grd;
    ctx.fillRect(-ribW / 2, lidTop, ribW, lidH);

    ctx.fillStyle = 'rgba(235,246,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-lidW * 0.25, lidTop + lidH * 0.28, lidW * 0.22, lidH * 0.16, -0.08, 0, TAU);
    ctx.fill();

    const bowY = lidTop - bowR * 0.28;
    drawBowLoop(-1, bowR, bowY, st);
    drawBowLoop(1, bowR, bowY, st);

    grd = ctx.createLinearGradient(-bowR * 0.35, bowY - bowR * 0.4, bowR * 0.35, bowY + bowR * 0.4);
    grd.addColorStop(0, st.ribbonLight);
    grd.addColorStop(0.55, st.ribbon);
    grd.addColorStop(1, st.ribbonDark);
    ctx.fillStyle = grd;
    rr(ctx, -bowR * 0.36, bowY - bowR * 0.44, bowR * 0.72, bowR * 0.82, bowR * 0.24);
    ctx.fill();

    const glint = clamp(0.2 + 0.3 * Math.sin(time * 2.2 + gf.phase) + gf.hoverT * 0.55 + hopWave * 0.5, 0, 1);
    if (glint > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawFourPointStar(ctx, lidW * 0.3, lidTop + lidH * 0.5, lidH * (0.25 + 0.2 * glint), `rgba(255,250,230,${(0.85 * glint).toFixed(2)})`);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawGifts() {
    if (drawProgress < 0.45) return;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (let i = 0; i < gifts.length; i++) drawGift(gifts[i]);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawStar() {
    const age = drawElapsed - DRAW_DURATION;
    if (age < 0) return;
    const x = g.cx;
    const y = g.starY;
    const sr = g.starR;
    const intro = clamp(age / 0.6, 0, 1);
    const pop = easeOutBack(intro);
    const free = clamp(age / 1.25, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    const shimmer = 0.5 + 0.5 * Math.sin(time * 5.2 + 0.8);
    let grd;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const haloR = sr * (5.4 + pulse * 0.75) * (1 + (1 - free) * 1.5);
    ctx.globalAlpha = clamp(intro * 1.4, 0, 1);
    ctx.drawImage(starGlowSprite, x - haloR, y - haloR, haloR * 2, haloR * 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 0.06);
    const rayCount = 14;
    for (let i = 0; i < rayCount; i++) {
      const primary = i % 2 === 0;
      const ang = (i / rayCount) * TAU;
      const len = sr * (primary ? 4.1 : 2.25) * (0.78 + 0.22 * Math.sin(time * 1.9 + i * 1.7)) * (0.65 + 0.35 * free) * pop;
      const halfW = sr * (primary ? 0.11 : 0.075);
      if (len <= 0) continue;
      ctx.save();
      ctx.rotate(ang);
      const rg = ctx.createLinearGradient(0, 0, len, 0);
      rg.addColorStop(0, 'rgba(255,244,205,0.75)');
      rg.addColorStop(0.45, 'rgba(255,216,120,0.28)');
      rg.addColorStop(1, 'rgba(255,190,70,0)');
      ctx.fillStyle = rg;
      ctx.globalAlpha = clamp(intro * (0.8 + 0.2 * shimmer), 0, 1);
      ctx.beginPath();
      ctx.moveTo(sr * 0.4, -halfW);
      ctx.lineTo(len, 0);
      ctx.lineTo(sr * 0.4, halfW);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    const flareLen = sr * (5.8 + 2.8 * (1 - free)) * (0.86 + 0.14 * pulse) * Math.min(1, Math.max(0, pop));
    for (let k = 0; k < 2; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 2);
      const fg = ctx.createLinearGradient(-flareLen, 0, flareLen, 0);
      fg.addColorStop(0, 'rgba(255,214,120,0)');
      fg.addColorStop(0.42, 'rgba(255,226,150,0.34)');
      fg.addColorStop(0.5, 'rgba(255,250,225,0.95)');
      fg.addColorStop(0.58, 'rgba(255,226,150,0.34)');
      fg.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = fg;
      ctx.globalAlpha = clamp(intro * (0.65 + 0.35 * pulse), 0, 1);
      ctx.beginPath();
      ctx.moveTo(-flareLen, 0);
      ctx.quadraticCurveTo(0, -sr * 0.34, flareLen, 0);
      ctx.quadraticCurveTo(0, sr * 0.34, -flareLen, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    const ringK = clamp(age / 0.85, 0, 1);
    if (ringK < 1) {
      ctx.globalAlpha = (1 - ringK) * 0.65;
      ctx.strokeStyle = 'rgba(255,225,150,1)';
      ctx.lineWidth = lerp(3.2, 0.5, ringK);
      ctx.beginPath();
      ctx.arc(x, y, sr * (1.2 + easeOutCubic(ringK) * 6.2), 0, TAU);
      ctx.stroke();
    }

    const bodyScale = pop * (1 + 0.045 * Math.sin(time * 3.1));
    const outer = sr * bodyScale;
    const inner = outer * 0.45;
    const starRot = -Math.PI / 2 + Math.sin(time * 0.65) * 0.07;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = clamp(intro * 1.2, 0, 1);
    ctx.fillStyle = 'rgba(255,196,80,0.55)';
    starPath(ctx, x, y, outer * 1.16, inner * 1.16, 5, starRot);
    ctx.fill();
    grd = ctx.createRadialGradient(x - outer * 0.22, y - outer * 0.24, outer * 0.04, x, y, outer * 1.02);
    grd.addColorStop(0, '#fffdf2');
    grd.addColorStop(0.32, '#fff1b8');
    grd.addColorStop(0.68, '#ffd15c');
    grd.addColorStop(1, '#e8992b');
    ctx.fillStyle = grd;
    starPath(ctx, x, y, outer, inner, 5, starRot);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,210,0.85)';
    ctx.lineWidth = Math.max(1, sr * 0.055);
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,252,235,0.5)';
    starPath(ctx, x - outer * 0.05, y - outer * 0.07, outer * 0.58, inner * 0.52, 5, starRot);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp((0.35 + 0.4 * shimmer) * intro, 0, 1);
    drawFourPointStar(ctx, x + outer * 0.05, y - outer * 0.06, outer * 0.55 * (0.85 + 0.15 * shimmer), '#ffffff');

    for (let i = 0; i < 6; i++) {
      const a = time * (0.35 + i * 0.05) + i * 1.24;
      const rad = sr * (1.35 + 0.45 * Math.sin(time * 1.3 + i * 2.1));
      const sx = x + Math.cos(a) * rad * 1.15;
      const sy = y + Math.sin(a * 1.17) * rad * 0.62;
      const tw = Math.max(0, Math.sin(time * (2.2 + i * 0.27) + i * 1.8));
      if (tw > 0.08) {
        ctx.globalAlpha = clamp(tw * intro * 0.9, 0, 1);
        drawFourPointStar(ctx, sx, sy, sr * 0.34 * (0.5 + 0.5 * tw), 'rgba(255,244,205,1)');
      }
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function drawRockets() {
    if (!rockets.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < rockets.length; i++) {
      const r = rockets[i];
      const halo = getHalo(r.trailCol);
      const d = 44;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(halo, r.x - d * 0.5, r.y - d * 0.5, d, d);
      ctx.strokeStyle = 'rgba(255,244,207,0.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - Math.cos(r.angle) * 18, r.y - Math.sin(r.angle) * 18);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r.x, r.y, 2.2, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSparks() {
    if (!sparks.length && !bursts.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < bursts.length; i++) {
      const b = bursts[i];
      const k = clamp(b.age / b.life, 0, 1);
      const a = 1 - k;
      if (b.type === 'ring') {
        const rad = lerp(b.r0, b.r1, easeOutCubic(k));
        ctx.globalAlpha = a * 0.34;
        ctx.strokeStyle = b.col.lightCss;
        ctx.lineWidth = lerp(2.6, 0.5, k);
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad, 0, TAU);
        ctx.stroke();
      } else {
        const rad = lerp(b.r0, b.r1, easeOutCubic(k));
        if (rad <= 0.5) continue;
        const grd = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, rad);
        grd.addColorStop(0, `rgba(255,255,255,${(0.9 * a).toFixed(3)})`);
        grd.addColorStop(0.3, rgbCss(b.col.light, 0.52 * a));
        grd.addColorStop(0.7, rgbCss(b.col.rgb, 0.18 * a));
        grd.addColorStop(1, rgbCss(b.col.rgb, 0));
        ctx.globalAlpha = 1;
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(b.x, b.y, rad, 0, TAU);
        ctx.fill();
      }
    }
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const k = clamp(s.life / s.maxLife, 0, 1);
      const flick = 0.72 + 0.28 * Math.sin(time * s.flicker + s.phase);
      const a = clamp(k * flick, 0, 1);
      const size = s.size * (0.45 + 0.55 * k);
      ctx.globalAlpha = a * 0.55;
      ctx.strokeStyle = s.col.lightCss;
      ctx.lineWidth = Math.max(0.7, size * 0.9);
      ctx.beginPath();
      ctx.moveTo(s.px, s.py);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      const d = size * 6.6;
      ctx.globalAlpha = a;
      ctx.drawImage(s.sprite, s.x - d * 0.5, s.y - d * 0.5, d, d);
      ctx.globalAlpha = a * 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(0.55, size * 0.42), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function render() {
    ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, g.w, g.h);
    ctx.drawImage(bgCanvas, 0, 0, g.w, g.h);
    drawSkyStars();
    drawSnowLayer(snowBack);
    drawTree();
    drawGifts();
    drawStar();
    drawRockets();
    drawSparks();
    drawSnowLayer(snowFront);
    drawBokeh();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    time += dt;
    updateDraw(dt);
    updateRotation(dt);
    updateSnow(dt);
    updateGifts(dt);
    updateRockets(dt);
    updateSparks(dt);
    render();
    requestAnimationFrame(frame);
  }

  initSprites();
  setupScene();
  buildHint();
  applyModeUI(false);
  updateMusicUI();
  syncRotateUI();
  audio.volume = 0;

  window.setTimeout(() => {
    if (intro) intro.classList.add('is-leaving');
  }, INTRO_DURATION - INTRO_FADE);
  window.setTimeout(startScene, INTRO_DURATION);

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  musicBtn.addEventListener('click', toggleMusic);
  replayBtn.addEventListener('click', replayDrawing);
  rotateBtn.addEventListener('click', toggleAutoRotate);
  audio.addEventListener('error', () => {
    clearGestureFallback();
    musicBlocked = false;
    if (!musicOn) return;
    musicOn = false;
    updateMusicUI();
    showToast('Không tìm thấy tệp nhạc nền.', 2800);
  });

  window.addEventListener('keydown', (e) => {
    if (!introDone) return;
    const target = e.target;
    if (target && target.closest && target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      toggleAutoRotate();
    } else if (e.code === 'KeyM') {
      toggleMusic();
    } else if (e.code === 'KeyR') {
      replayDrawing();
    }
  });

  window.addEventListener('blur', () => {
    if (!drag.active) return;
    cancelDrag();
    hoverActive = false;
    hoveredGift = null;
    canvas.style.cursor = 'default';
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      buildHint();
      setupScene();
    }, 120);
  });

  if (coarseQuery.addEventListener) coarseQuery.addEventListener('change', buildHint);
  else if (coarseQuery.addListener) coarseQuery.addListener(buildHint);

  lastFrame = performance.now();
  requestAnimationFrame(frame);
})();
