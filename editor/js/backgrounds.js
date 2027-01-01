// Background generators.
//
// Every generator works in "strip" coordinates: slide n covers x = n*W .. (n+1)*W of one
// endless picture. That makes a carousel flow from slide to slide as people swipe.

import { hash, noise } from './random.js';
import { hexToLab, labToRgb, mix, ramp, rgba, lch, fromLch, isDark } from './color.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Three box blurs, close to a Gaussian. Used instead of ctx.filter, which Safari lacks. */
export function blurCanvas(canvas, radius) {
  const r = Math.round(radius);
  if (r < 1) return canvas;
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  let src = new Float32Array(img.data), dst = new Float32Array(src.length);
  // Premultiply so transparent pixels do not darken the edges.
  for (let i = 0; i < src.length; i += 4) { const a = src[i + 3] / 255; src[i] *= a; src[i + 1] *= a; src[i + 2] *= a; }
  const pass = (n, lines, step, jump) => {
    const size = r * 2 + 1;
    for (let l = 0; l < lines; l++) {
      for (let c = 0; c < 4; c++) {
        const o = l * jump + c;
        let sum = 0;
        for (let i = -r; i <= r; i++) sum += src[o + Math.min(n - 1, Math.max(0, i)) * step];
        for (let i = 0; i < n; i++) {
          dst[o + i * step] = sum / size;
          sum += src[o + Math.min(n - 1, i + r + 1) * step] - src[o + Math.max(0, i - r) * step];
        }
      }
    }
    [src, dst] = [dst, src];
  };
  for (let i = 0; i < 3; i++) { pass(w, h, 4, w * 4); pass(h, w, w * 4, 4); }
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3] / 255 || 1;
    img.data[i] = src[i] / a; img.data[i + 1] = src[i + 1] / a; img.data[i + 2] = src[i + 2] / a; img.data[i + 3] = src[i + 3];
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function mesh(ctx, W, H, st, index) {
  const q = 9;
  const w = Math.ceil(W / q), h = Math.ceil(H / q);
  const cv = makeCanvas(w, h), cx = cv.getContext('2d'), img = cx.createImageData(w, h);
  const labs = st.palette.map(hexToLab);
  const cell = 560 * st.scale;
  const colourAt = (i, j) => {
    if (hash(st.seed, i, j, 1) > 0.25 + st.density * 0.7) return labs[0];
    return labs[1 + Math.floor(hash(st.seed, i, j, 2) * 3)];
  };
  const points = new Map();
  const point = (i, j) => {
    const key = i * 4096 + j;
    let p = points.get(key);
    if (!p) {
      p = [i + 0.15 + 0.7 * hash(st.seed, i, j, 3), j + 0.15 + 0.7 * hash(st.seed, i, j, 4), colourAt(i, j)];
      points.set(key, p);
    }
    return p;
  };
  const sx = W / w, sy = H / h;
  for (let y = 0, o = 0; y < h; y++) {
    for (let x = 0; x < w; x++, o += 4) {
      let gx = ((x + 0.5) * sx + index * W) / cell, gy = ((y + 0.5) * sy) / cell;
      const nx = noise(st.seed + 11, gx * 1.3, gy * 1.3), ny = noise(st.seed + 23, gx * 1.3, gy * 1.3);
      gx += (nx - 0.5) * 1.1; gy += (ny - 0.5) * 1.1;
      const ci = Math.floor(gx), cj = Math.floor(gy);
      let L = 0, a = 0, b = 0, sum = 0;
      for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) {
        const p = point(i, j), d = ((p[0] - gx) ** 2 + (p[1] - gy) ** 2) / 2.25;
        if (d >= 1) continue;
        const k = (1 - d) ** 5;
        L += p[2][0] * k; a += p[2][1] * k; b += p[2][2] * k; sum += k;
      }
      const c = labToRgb([L / sum, a / sum, b / sum]);
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0);
  ctx.drawImage(cv, 0, 0, W, H);
}

function waves(ctx, W, H, st, index) {
  const n = Math.round(3 + st.density * 9);
  ctx.fillStyle = st.palette[0];
  ctx.fillRect(0, 0, W, H);
  const len = 1100 * st.scale;
  const gap = H / (n + 0.6);
  for (let k = 0; k < n; k++) {
    const ph = (i) => hash(st.seed, k, i) * Math.PI * 2;
    const amp = Math.min(gap * 0.95, 130) * (0.55 + hash(st.seed, k, 9) * 0.75);
    const f1 = ((Math.PI * 2) / len) * (0.8 + hash(st.seed, k, 7) * 0.5);
    const f2 = f1 * (1.9 + hash(st.seed, k, 8) * 0.8);
    const y0 = gap * (k + 0.95);
    const colour = ramp(st.palette, (k + 1) / n);
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) {
      const g = x + index * W;
      ctx.lineTo(x, y0 + amp * (Math.sin(g * f1 + ph(1)) * 0.7 + Math.sin(g * f2 + ph(2)) * 0.3));
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, y0 - amp, 0, y0 + gap * 1.8);
    grad.addColorStop(0, mix(colour, '#ffffff', 0.1));
    grad.addColorStop(0.55, colour);
    grad.addColorStop(1, mix(colour, st.palette[0], 0.18));
    ctx.fillStyle = grad;
    ctx.fill();
  }
}

const SHAPES = [
  (c, s) => { c.moveTo(0, 0); c.arc(0, 0, s, 0, Math.PI / 2); c.closePath(); },
  (c, s) => { c.moveTo(0, 0); c.arc(0, 0, s, 0, Math.PI / 2); c.closePath(); },
  (c, s) => { c.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); },
  (c, s) => { c.arc(s / 2, 0, s / 2, 0, Math.PI); c.closePath(); },
  (c, s) => { c.moveTo(0, 0); c.lineTo(s, 0); c.lineTo(0, s); c.closePath(); },
  (c, s) => { c.rect(0, 0, s, s); },
  (c, s) => { for (let i = 0; i < 4; i++) c.rect(0, (i * s) / 4, s, s / 8); },
  (c, s) => { for (let i = 0; i < 16; i++) { const x = ((i % 4) + 0.5) * (s / 4), y = (Math.floor(i / 4) + 0.5) * (s / 4); c.moveTo(x + s / 14, y); c.arc(x, y, s / 14, 0, 7); } },
  (c, s) => { const a = s * 0.34; c.rect(a, s * 0.08, s - 2 * a, s * 0.84); c.rect(s * 0.08, a, a - s * 0.08, s - 2 * a); c.rect(s - a, a, a - s * 0.08, s - 2 * a); },
  (c, s) => { c.arc(0, 0, s, 0, Math.PI / 2); c.arc(0, 0, s * 0.66, Math.PI / 2, 0, true); c.closePath(); c.moveTo(s * 0.33, 0); c.arc(0, 0, s * 0.33, 0, Math.PI / 2); c.lineTo(0, 0); c.closePath(); },
];

function geometric(ctx, W, H, st, index, quiet) {
  ctx.fillStyle = st.palette[0];
  ctx.fillRect(0, 0, W, H);
  // A whole number of columns per slide keeps the seam between slides clean.
  const cols = Math.max(2, Math.round(W / (180 * st.scale))), s = W / cols, rows = Math.ceil(H / s);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const g = i + index * cols;
    if (hash(st.seed, g, j, 1) > 0.15 + st.density * 0.85) continue;
    const x = i * s, y = j * s;
    const busy = quiet.some((r) => r.x < x + s + 10 && r.x + r.w > x - 10 && r.y < y + s + 6 && r.y + r.h > y - 6);
    const colour = st.palette[1 + Math.floor(hash(st.seed, g, j, 2) * 3)];
    const second = st.palette[1 + Math.floor(hash(st.seed, g, j, 5) * 3)];
    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.rotate((Math.floor(hash(st.seed, g, j, 3) * 4) * Math.PI) / 2);
    ctx.translate(-s / 2, -s / 2);
    if (!busy && colour !== second && hash(st.seed, g, j, 6) < 0.35) {
      ctx.fillStyle = mix(st.palette[0], second, 0.9);
      ctx.fillRect(0, 0, s + 0.5, s + 0.5);
    }
    ctx.beginPath();
    SHAPES[Math.floor(hash(st.seed, g, j, 4) * SHAPES.length)](ctx, s);
    ctx.fillStyle = busy ? mix(st.palette[0], colour, 0.09) : colour;
    ctx.fill();
    ctx.restore();
  }
}

export function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wall(ctx, W, H, st, index, _quiet, covers, px) {
  const shrink = st.blur > 1 ? Math.min(1, 3 / st.blur) : 1;
  const k = px * shrink;
  const cv = makeCanvas(W * k, H * k), c = cv.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.fillStyle = st.palette[0];
  c.fillRect(0, 0, cv.width, cv.height);
  c.scale(cv.width / W, cv.height / H);

  const a = (st.tilt * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const ox = index * W;
  c.translate(-ox, H / 2);
  c.rotate(a);
  // Slide corners in the rotated frame tell us which cells are visible.
  const corners = [[ox, -H / 2], [ox + W, -H / 2], [ox, H / 2], [ox + W, H / 2]].map(([x, y]) => [x * cos + y * sin, -x * sin + y * cos]);
  const cw = 330 * st.scale, ch = cw / 1.26;
  const dx = cw * (1.05 - st.overlap), dy = ch * (1.06 - st.overlap);
  const i0 = Math.floor(Math.min(...corners.map((p) => p[0])) / dx) - 1, i1 = Math.ceil(Math.max(...corners.map((p) => p[0])) / dx) + 1;
  const j0 = Math.floor(Math.min(...corners.map((p) => p[1])) / dy) - 2, j1 = Math.ceil(Math.max(...corners.map((p) => p[1])) / dy) + 1;
  const n = covers.length;
  const stride = n < 3 ? 1 : Math.max(2, Math.round(n * 0.38));
  for (let i = i0; i <= i1; i++) {
    const shift = hash(st.seed, i, 99) * dy;
    for (let j = j0; j <= j1; j++) {
      const grow = 0.96 + hash(st.seed, i, j, 2) * (0.1 + st.overlap * 0.5);
      const w = cw * grow, h = ch * grow;
      const x = i * dx + (cw - w) / 2, y = j * dy + shift + (ch - h) / 2;
      const cover = covers[(((j + i * stride + st.seed) % n) + n) % n];
      c.save();
      c.translate(x + w / 2, y + h / 2);
      c.rotate((hash(st.seed, i, j, 3) - 0.5) * st.overlap * 0.25);
      if (st.overlap > 0.02) { c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 26 * k; c.shadowOffsetY = 8 * k; }
      roundRect(c, -w / 2, -h / 2, w, h, 10);
      c.fillStyle = '#222';
      c.fill();
      c.shadowColor = 'transparent';
      c.clip();
      cover(c, -w / 2, -h / 2, w, h);
      c.restore();
    }
  }
  if (st.blur > 0) blurCanvas(cv, st.blur * k * 0.6);
  ctx.drawImage(cv, 0, 0, W, H);

  const [base, c1, c2] = st.palette, g = st.gradient;
  // Multiply first, so covers take on the colour and keep their contrast, then fade to the base.
  const wash = (stops) => {
    const gr = ctx.createLinearGradient(0, 0, W * 0.35, H);
    stops.forEach(([at, colour]) => gr.addColorStop(at, colour));
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
  };
  ctx.globalCompositeOperation = 'multiply';
  wash([[0, rgba(mix(c1, '#ffffff', 0.25), g)], [0.55, rgba(mix(c2, '#ffffff', 0.1), g)], [1, rgba(mix(c2, base, 0.5), g)]]);
  ctx.globalCompositeOperation = 'source-over';
  wash([[0, rgba(base, 0.12 * g)], [0.35, rgba(base, 0.3 * g)], [1, rgba(base, Math.min(1, 1.15 * g))]]);
}

let grainTile = { seed: null, canvas: null };
function grain(ctx, W, H, st) {
  if (!st.grain) return;
  if (grainTile.seed !== st.seed) {
    const cv = makeCanvas(256, 256), cx = cv.getContext('2d'), img = cx.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const v = (hash(st.seed, i, 5) + hash(st.seed, i, 6)) * 127.5;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    cx.putImageData(img, 0, 0);
    grainTile = { seed: st.seed, canvas: cv };
  }
  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = st.grain * 0.55;
  ctx.fillStyle = ctx.createPattern(grainTile.canvas, 'repeat');
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

/** The dark diagonal gradient behind pakgamedev.com, stretched along the whole strip. */
export function siteStops(palette) {
  const [base, c1, c2] = palette, [L, C, hue] = lch(base);
  const tint = (c, k) => { const [, ch, h] = lch(c); return isDark(base) ? fromLch(Math.max(L, 0.2) + 0.08, Math.min(ch, 0.065) * k, h) : fromLch(Math.min(L, 0.93) - 0.03, Math.min(ch, 0.07) * k, h); };
  return [tint(c1, 1), base, tint(c2, 0.55), fromLch(isDark(base) ? L * 0.66 : Math.min(1, L + 0.03), C * 0.4, hue)];
}
function site(ctx, W, H, st, index) {
  const stops = siteStops(st.palette), n = stops.length;
  // Lines of equal colour lean 45 degrees, so x + y is all that matters.
  const period = 3400 * st.scale, from = index * W + (st.seed % 100) * 0.13 * period, span = W + H;
  const g = ctx.createLinearGradient(0, 0, span / 2, span / 2);
  for (let i = 0; i <= 24; i++) {
    const t = ((((from + (i / 24) * span) / period) % 1) + 1) % 1 * n, k = Math.floor(t);
    g.addColorStop(i / 24, mix(stops[k % n], stops[(k + 1) % n], t - k));
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (!st.scan) return;
  ctx.fillStyle = `rgba(0,0,0,${0.3 * st.scan})`;
  for (let y = 2; y < H; y += 4) ctx.fillRect(0, y, W, 2);
}

/* Truck art: bands of flowers, petals, eyes and diamonds, like the panels of a painted truck. */
const petal = (c, r, w) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(w, -r * 0.35, w * 0.9, -r * 0.9, 0, -r); c.bezierCurveTo(-w * 0.9, -r * 0.9, -w, -r * 0.35, 0, 0); c.fill(); };
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const around = (c, n, fn) => { for (let i = 0; i < n; i++) { c.save(); c.rotate((i / n) * Math.PI * 2); fn(i); c.restore(); } };
const MOTIFS = [
  // Flower
  (c, s, [a, b, d]) => { c.fillStyle = a; around(c, 8, () => petal(c, s * 0.47, s * 0.15)); c.fillStyle = b; around(c, 8, () => petal(c, s * 0.3, s * 0.08)); c.fillStyle = d; dot(c, 0, 0, s * 0.1); around(c, 8, () => { c.rotate(Math.PI / 8); dot(c, 0, -s * 0.42, s * 0.028); }); },
  // Diamond within diamonds
  (c, s, [a, b, d]) => { [[0.5, a], [0.34, b], [0.17, d]].forEach(([r, f]) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, -s * r); c.lineTo(s * r, 0); c.lineTo(0, s * r); c.lineTo(-s * r, 0); c.fill(); }); c.fillStyle = a; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) dot(c, x * s * 0.4, y * s * 0.4, s * 0.05); },
  // Fan of petals
  (c, s, [a, b, d]) => { c.translate(0, s * 0.5); for (const [r, f] of [[0.98, a], [0.72, b], [0.4, d]]) { c.fillStyle = f; for (let i = -3; i <= 3; i++) { c.save(); c.rotate(i * 0.42); petal(c, s * r, s * r * 0.21); c.restore(); } } },
  // Eye
  (c, s, [a, b, d]) => { const lid = (k) => { c.beginPath(); c.moveTo(-s * 0.48 * k, 0); c.quadraticCurveTo(0, -s * 0.5 * k, s * 0.48 * k, 0); c.quadraticCurveTo(0, s * 0.5 * k, -s * 0.48 * k, 0); c.fill(); }; c.fillStyle = a; lid(1); c.fillStyle = b; lid(0.74); c.fillStyle = d; dot(c, 0, 0, s * 0.13); c.fillStyle = a; dot(c, 0, 0, s * 0.055); c.fillStyle = b; for (const y of [-0.4, 0.4]) for (const x of [-0.34, 0, 0.34]) dot(c, x * s, y * s, s * 0.035); },
  // Scallops
  (c, s, [a, b, d]) => { c.translate(0, -s * 0.5); for (const [r, f] of [[0.5, a], [0.35, b], [0.18, d]]) { c.fillStyle = f; c.beginPath(); c.arc(0, 0, s * r, 0, Math.PI); c.fill(); } c.fillStyle = b; dot(c, 0, s * 0.72, s * 0.07); c.fillStyle = a; dot(c, -s * 0.36, s * 0.66, s * 0.05); dot(c, s * 0.36, s * 0.66, s * 0.05); },
];
function truck(ctx, W, H, st, index, quiet) {
  const [base, ...cs] = st.palette;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const cols = Math.max(2, Math.round(W / (215 * st.scale))), s = W / cols;
  let last = -1;
  for (let j = 0, y = 0; y < H; j++) {
    let kind = Math.floor(hash(st.seed, j, 1) * MOTIFS.length);
    if (kind === last) kind = (kind + 1) % MOTIFS.length;
    last = kind;
    const turn = Math.floor(hash(st.seed, j, 2) * 3), tone = [0, 1, 2].map((i) => cs[(i + turn) % 3]);
    const plain = hash(st.seed, j, 3) > 0.2 + st.density * 0.8;
    const ground = mix(base, cs[(turn + 1) % 3], 0.16);
    const busyAt = (x) => quiet.some((r) => r.x < x + s + 14 && r.x + r.w > x - 14 && r.y < y + s + 14 && r.y + r.h > y - 14);
    for (let i = 0; i < cols; i++) {
      const x = i * s, busy = busyAt(x), calm = (c) => (busy ? mix(base, c, 0.1) : c);
      ctx.fillStyle = busy ? mix(base, ground, 0.35) : ground;
      ctx.fillRect(x, y, s + 0.5, s + 0.5);
      if (!plain) { ctx.save(); ctx.translate(x + s / 2, y + s / 2); MOTIFS[kind](ctx, s * 0.94, tone.map(calm)); ctx.restore(); }
      // A beaded ribbon between bands.
      const rib = s * 0.15;
      ctx.fillStyle = calm(tone[0]);
      ctx.fillRect(x, y + s, s + 0.5, rib);
      ctx.fillStyle = calm(tone[2]);
      for (let d = 0; d < 6; d++) dot(ctx, x + ((d + 0.5) * s) / 6, y + s + rib / 2, rib * 0.27);
    }
    y += s * 1.15;
  }
}

const GENERATORS = { site, truck, mesh, waves, geometric, wall };

/**
 * @param quiet  rectangles that hold text, so patterns can calm down behind them
 * @param covers functions that draw a cover into a rectangle, for the cover wall
 * @param px     device pixels per slide pixel
 */
export function paintBackground(ctx, W, H, style, { index = 0, quiet = [], covers = [], px = 1 } = {}) {
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  const kind = style.bg === 'wall' && !covers.length ? 'mesh' : style.bg;
  GENERATORS[kind](ctx, W, H, style, index, quiet, covers, px);
  grain(ctx, W, H, style);
  ctx.restore();
}
