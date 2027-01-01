import { fromLch } from './color.js';

const FALLBACK = '"Noto Nastaliq Urdu", "Noto Sans", "Noto Sans JP", "Noto Sans SC", "Noto Sans KR", "Noto Sans Arabic", "Hiragino Sans", "Microsoft YaHei", system-ui, sans-serif';

/**
 * Heading and body pairs. `track` is heading letter spacing in em, `lead` its line height,
 * `caps` sets headings in capitals. Rajdhani is the font of pakgamedev.com.
 */
export const FONTS = {
  rajdhani: { name: 'Rajdhani', head: 'Rajdhani', hw: 700, body: 'Rajdhani', track: -0.005, lead: 0.98, k: 1.14, bk: 1.14, caps: true },
  unbounded: { name: 'Unbounded', head: 'Unbounded', hw: 800, body: 'Onest', track: -0.045, lead: 1.1, k: 0.84 },
  bricolage: { name: 'Bricolage', head: 'Bricolage Grotesque', hw: 800, body: 'Figtree', track: -0.035, lead: 1.0, k: 1 },
  anton: { name: 'Anton', head: 'Anton', hw: 400, body: 'Archivo', track: -0.005, lead: 1.14, k: 1.12 },
  pixelify: { name: 'Pixelify', head: 'Pixelify Sans', hw: 700, body: 'Sometype Mono', track: -0.02, lead: 1.0, k: 1.04, bk: 0.92 },
  young: { name: 'Young Serif', head: 'Young Serif', hw: 400, body: 'Hanken Grotesk', track: -0.02, lead: 1.1, k: 0.96 },
  bagel: { name: 'Bagel Fat', head: 'Bagel Fat One', hw: 400, body: 'Figtree', track: -0.01, lead: 1.04, k: 1.02 },
  jacquard: { name: 'Jacquard', head: 'Jacquard 24', hw: 400, body: 'Sometype Mono', track: 0, lead: 0.92, k: 1.3, bk: 0.92 },
};
export const stack = (family) => `"${family}", ${FALLBACK}`;

export const BACKGROUNDS = {
  site: { name: 'pakgamedev.com', uses: ['seed', 'scale', 'scan', 'grain'] },
  truck: { name: 'Truck art', uses: ['seed', 'scale', 'density', 'grain'] },
  mesh: { name: 'Mesh gradient', uses: ['seed', 'scale', 'density', 'grain'] },
  waves: { name: 'Waves', uses: ['seed', 'scale', 'density', 'grain'] },
  geometric: { name: 'Geometric', uses: ['seed', 'scale', 'density', 'grain'] },
  wall: { name: 'Cover wall', uses: ['seed', 'scale', 'tilt', 'overlap', 'blur', 'gradient', 'grain'] },
};

export const CONTROLS = {
  seed: { name: 'Seed', tip: 'A different arrangement for every number' },
  scale: { name: 'Scale', min: 0.5, max: 2, step: 0.05 },
  density: { name: 'Density', min: 0, max: 1, step: 0.05 },
  grain: { name: 'Grain', min: 0, max: 1, step: 0.05 },
  scan: { name: 'Scanlines', min: 0, max: 1, step: 0.05 },
  tilt: { name: 'Tilt', min: -30, max: 30, step: 1, unit: '°' },
  overlap: { name: 'Overlap', min: 0, max: 0.5, step: 0.02 },
  blur: { name: 'Blur', min: 0, max: 24, step: 1, unit: 'px' },
  gradient: { name: 'Gradient', min: 0, max: 1, step: 0.05 },
};

const common = { seed: 7, scale: 1, density: 0.6, grain: 0.35, scan: 0.4, tilt: -14, overlap: 0.12, blur: 0, gradient: 0.75 };

/** palette: [base, colour 1, colour 2, colour 3]. Text colour is worked out from these. */
export const THEMES = {
  pakgamedev: { name: 'pakgamedev.com', palette: ['#0f172a', '#22c55e', '#84cc16', '#facc15'], fonts: 'rajdhani', bg: 'site', seed: 2, grain: 0 },
  club: { name: 'Game Dev Club', palette: ['#0f172a', '#22d3ee', '#22c55e', '#c084fc'], fonts: 'rajdhani', bg: 'site', seed: 5, grain: 0 },
  awards: { name: 'Awards night', palette: ['#0b0a08', '#c5a550', '#8a6a2a', '#f4e3b0'], fonts: 'rajdhani', bg: 'site', seed: 3, grain: 0.15, scan: 0 },
  truck: { name: 'Truck art', palette: ['#14213d', '#ffc42e', '#e6286e', '#12a5a0'], fonts: 'bagel', bg: 'truck', seed: 14, density: 0.8, grain: 0.1 },
  arcade: { name: 'Arcade dusk', palette: ['#1a1038', '#ff4d6d', '#ff9f45', '#5b3df5'], fonts: 'unbounded', bg: 'mesh', seed: 12, density: 0.62, scale: 1.1 },
  poster: { name: 'Poster wall', palette: ['#0f1420', '#ff6a3d', '#2f6bff', '#ffd23f'], fonts: 'anton', bg: 'wall', seed: 3 },
  blocks: { name: 'Building blocks', palette: ['#dbe7f0', '#f0452f', '#1d4fd7', '#f7bd1e'], fonts: 'bricolage', bg: 'geometric', seed: 21, density: 0.7, grain: 0.2 },
  lagoon: { name: 'Lagoon', palette: ['#04313b', '#0a7f86', '#28bfa0', '#c9f27b'], fonts: 'bagel', bg: 'waves', seed: 5, density: 0.5, grain: 0.25 },
  bubblegum: { name: 'Bubblegum', palette: ['#ffdcea', '#ff86b4', '#a999ff', '#ffe27a'], fonts: 'bagel', bg: 'waves', seed: 9, density: 0.35, grain: 0.15 },
  handheld: { name: 'Handheld', palette: ['#c5d48a', '#5f8a3a', '#2f5d34', '#93b253'], fonts: 'pixelify', bg: 'geometric', seed: 33, density: 0.55, scale: 0.7, grain: 0 },
  crypt: { name: 'Crypt', palette: ['#120c14', '#8f1630', '#43295c', '#c0782f'], fonts: 'jacquard', bg: 'mesh', seed: 40, density: 0.5, grain: 0.8, scale: 0.9 },
  glacier: { name: 'Glacier', palette: ['#e6eef8', '#86b6ff', '#c9a8ff', '#ffc6ad'], fonts: 'young', bg: 'mesh', seed: 18, density: 0.75, grain: 0.3, scale: 1.3 },
};
for (const key of Object.keys(THEMES)) THEMES[key] = { ...common, ...THEMES[key] };

export const STYLE_KEYS = ['palette', 'fonts', 'bg', ...Object.keys(CONTROLS)];

export function applyTheme(style, key) {
  const t = THEMES[key];
  for (const k of STYLE_KEYS) if (!style.locks[k]) style[k] = Array.isArray(t[k]) ? [...t[k]] : t[k];
  style.theme = key;
}

function randomPalette(r) {
  const presets = Object.values(THEMES);
  if (r() < 0.35) return [...presets[Math.floor(r() * presets.length)].palette];
  const h = r() * Math.PI * 2;
  const spread = [0.5, 0.9, 2.1, 2.6][Math.floor(r() * 4)];
  const dark = r() < 0.62;
  return [
    dark ? fromLch(0.2 + r() * 0.06, 0.055, h) : fromLch(0.92 + r() * 0.03, 0.03, h),
    fromLch(0.66, 0.2, h + spread * 0.5),
    fromLch(dark ? 0.52 : 0.74, 0.17, h - spread * 0.5),
    fromLch(0.84, 0.14, h + spread),
  ];
}

export function shuffleStyle(style, hasCovers) {
  const r = Math.random;
  const pick = (o, not) => {
    const keys = Object.keys(o).filter((k) => k !== not);
    return keys[Math.floor(r() * keys.length)];
  };
  const range = (a, b, step) => Math.round((a + r() * (b - a)) / step) * step;
  const next = {
    palette: randomPalette(r),
    fonts: pick(FONTS, style.fonts),
    bg: pick(BACKGROUNDS, hasCovers ? style.bg : 'wall'),
    seed: Math.floor(r() * 1000),
    scale: range(0.7, 1.5, 0.05),
    density: range(0.35, 0.85, 0.05),
    grain: range(0, 0.7, 0.05),
    scan: r() < 0.5 ? 0 : range(0.2, 0.6, 0.05),
    tilt: range(-22, 22, 1),
    overlap: range(0, 0.3, 0.02),
    blur: r() < 0.6 ? 0 : range(2, 10, 1),
    gradient: range(0.6, 0.95, 0.05),
  };
  for (const k of STYLE_KEYS) if (!style.locks[k]) style[k] = typeof next[k] === 'number' ? +next[k].toFixed(2) : next[k];
  style.theme = null;
}
