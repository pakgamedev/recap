// The only way a slide becomes pixels. Preview, thumbnails and export all call
// renderSlide(), so what you see is what you save.

import { Scene, paintProjectCover } from './scene.js';
import { layout } from './layouts.js';
import { paintBackground, makeCanvas, blurCanvas } from './backgrounds.js';
import { luminance, hexToRgb, contrastLum, contrast, inksFor, isDark, lch, fromLch, rgba, mix } from './color.js';
import { wallGames } from './state.js';
import { FONTS, stack } from './themes.js';
import { SIZES } from './config.js';
import { settled, logo } from './images.js';

/**
 * Choose text colours from what is really behind the text, and how much veil is
 * needed for the worst spot to still reach a 4.5:1 contrast.
 */
export function legibility(bg, W, H, rects, palette) {
  const inks = inksFor(palette), dark = isDark(palette[0]);
  const q = 12, small = makeCanvas(W / q, H / q), cx = small.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(bg, 0, 0, small.width, small.height);
  const data = cx.getImageData(0, 0, small.width, small.height).data;
  const px = [];
  for (const r of rects) {
    const x1 = Math.min(small.width, Math.ceil((r.x + r.w) / q)), y1 = Math.min(small.height, Math.ceil((r.y + r.h) / q));
    for (let y = Math.max(0, Math.floor(r.y / q)); y < y1; y++) for (let x = Math.max(0, Math.floor(r.x / q)); x < x1; x++) {
      const o = (y * small.width + x) * 4;
      px.push([data[o], data[o + 1], data[o + 2]]);
    }
  }
  if (!px.length) px.push(hexToRgb(palette[0]));
  const worst = (color, sample) => {
    const l = luminance(hexToRgb(color));
    const all = sample.map((p) => contrastLum(l, luminance(p))).sort((a, b) => a - b);
    return all[Math.floor(all.length * 0.02)];
  };
  // Stay with the theme's usual ink across the carousel unless the other is far better.
  const own = dark ? 'light' : 'dark', other = dark ? 'dark' : 'light';
  const key = worst(inks[own], px) * 2.2 < worst(inks[other], px) ? other : own;
  const ink = inks[key], paper = inks[key === 'light' ? 'dark' : 'light'];
  const [L, C, h] = lch(palette[0]);
  const veil = key === 'light' ? fromLch(Math.min(L, 0.2), Math.min(C, 0.06), h) : fromLch(Math.max(L, 0.94), Math.min(C, 0.04), h);
  const v = hexToRgb(veil);
  let alpha = 0, behind = px;
  while (alpha < 0.9 && worst(ink, behind) < 4.6) {
    alpha += 0.06;
    behind = px.map((p) => p.map((c, i) => c + (v[i] - c) * alpha));
  }
  // Large numbers need 3:1, small coloured text 4.5:1. Otherwise they use the ink.
  const colours = palette.slice(1).map((c) => [c, worst(c, behind)]).sort((a, b) => b[1] - a[1]);
  const vividness = (c) => lch(c)[1];
  // The first colour leads. The others step in only where it cannot be read.
  const pick = (min) => (worst(palette[1], behind) >= min ? palette[1] : null) || colours.filter((c) => c[1] >= min).sort((a, b) => vividness(b[0]) - vividness(a[0]))[0]?.[0] || ink;
  const block = [...palette.slice(1)].sort((a, b) => contrast(b, palette[0]) * vividness(b) - contrast(a, palette[0]) * vividness(a))[0];
  return {
    veil, alpha,
    pal: { ink, paper, muted: mix(ink, veil, 0.14), faint: rgba(ink, 0.45), accent: pick(3.1), accentText: pick(4.6), base: palette[0], block },
  };
}

/** Light or dark text, whichever reads better on this one spot. */
function bestInk(ctx, r, k, palette) {
  const s = makeCanvas(24, 6), cx = s.getContext('2d', { willReadFrequently: true }), { light, dark } = inksFor(palette);
  cx.drawImage(ctx.canvas, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, 24, 6);
  const d = cx.getImageData(0, 0, 24, 6).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += luminance([d[i], d[i + 1], d[i + 2]]);
  const l = sum / (d.length / 4);
  return contrastLum(luminance(hexToRgb(light)), l) > contrastLum(luminance(hexToRgb(dark)), l) ? light : dark;
}

function paintVeil(ctx, W, H, rects, color, alpha) {
  const q = 15, pad = 64, m = makeCanvas(W / q, H / q), cx = m.getContext('2d', { willReadFrequently: true });
  cx.fillStyle = color;
  for (const r of rects) cx.fillRect((r.x - pad) / q, (r.y - pad) / q, (r.w + 2 * pad) / q, (r.h + 2 * pad) / q);
  blurCanvas(m, 4);
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha * 1.12);
  ctx.drawImage(m, 0, 0, W, H);
  ctx.restore();
}

/**
 * @param px device pixels per slide pixel: 1 for preview and export, less for thumbnails
 * @returns the nodes that were placed, so the editor can make them clickable
 */
export function renderSlide(canvas, state, slide, { index = 0, px = 1, size = state.size } = {}) {
  const { w: W, h: H } = SIZES[size];
  canvas.width = Math.round(W * px);
  canvas.height = Math.round(H * px);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  ctx.imageSmoothingQuality = 'high';

  const sc = new Scene(state, W, H);
  layout(sc, slide);

  const quiet = sc.nodes.filter((n) => n.quiet).map((n) => n.rect);
  const list = wallGames(state);
  const style = slide.bg ? { ...state.style, bg: slide.bg } : state.style;
  paintBackground(ctx, W, H, style, {
    index, quiet, px,
    covers: list.map((p) => (c, x, y, w, h) => paintProjectCover(c, state, p, x, y, w, h)),
  });
  const { pal, veil, alpha } = legibility(canvas, W, H, quiet, style.palette);
  if (alpha > 0) paintVeil(ctx, W, H, quiet, veil, alpha);
  for (const n of sc.nodes) n.draw(ctx, n.local ? { ...pal, local: bestInk(ctx, n.rect, canvas.width / W, style.palette) } : pal, px);
  return sc.nodes;
}

/** Words on a slide, for screen readers. */
export const describe = (nodes) => nodes.map((n) => n.text || n.label).filter(Boolean).join('. ');

export async function fontsReady(state) {
  const f = FONTS[state.style.fonts];
  const text = JSON.stringify([state.games.map((g) => [g.title, g.studio]), state.slides.map((s) => [s.text, s.items])]) + ' ABCXYZabcxyz0123456789.,#%|…’';
  await Promise.all([
    document.fonts.load(`${f.hw} 40px ${stack(f.head)}`, text + text.toUpperCase()),
    document.fonts.load(`500 40px ${stack(f.body)}`, text),
    document.fonts.load(`700 40px ${stack(f.body)}`, text),
    document.fonts.load('700 40px "Noto Nastaliq Urdu"', text),
  ].map((p) => p.catch(() => {})));
}

/** Theme and font pickers show every heading font at once. */
export const allFontsReady = () => Promise.all(Object.values(FONTS).flatMap((f) => [`${f.hw} 40px ${stack(f.head)}`, `500 40px ${stack(f.body)}`, `700 40px ${stack(f.body)}`]).map((x) => document.fonts.load(x).catch(() => {})));

/** Wait for every font and picture the recap needs. */
export async function ready(state) {
  await Promise.all([fontsReady(state), logo.ready, settled([...state.games.map((g) => g.art), ...state.slides.flatMap((s) => [s.hero, s.emblem])])]);
}
