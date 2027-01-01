// Colour maths in OKLab, contrast checks, and palette extraction.

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}
export const rgba = (hex, a) => `rgba(${hexToRgb(hex).join(',')},${a})`;

const toLinear = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function rgbToLab([r, g, b]) {
  r = toLinear(r); g = toLinear(g); b = toLinear(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
export function labToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    toGamma(clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    toGamma(clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ];
}
export const hexToLab = (hex) => rgbToLab(hexToRgb(hex));
export const labToHex = (lab) => rgbToHex(labToRgb(lab));

export function lch(hex) {
  const [L, a, b] = hexToLab(hex);
  return [L, Math.hypot(a, b), Math.atan2(b, a)];
}
export const fromLch = (L, C, h) => labToHex([L, C * Math.cos(h), C * Math.sin(h)]);

export function mix(a, b, t) {
  const A = hexToLab(a), B = hexToLab(b);
  return labToHex(A.map((v, i) => v + (B[i] - v) * t));
}
/** Colour at t (0..1) along a list of colours. */
export function ramp(colors, t) {
  const x = clamp(t) * (colors.length - 1);
  const i = Math.min(colors.length - 2, Math.floor(x));
  return mix(colors[i], colors[i + 1], x - i);
}

export function luminance([r, g, b]) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
export function contrastLum(a, b) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
export const contrast = (a, b) => contrastLum(luminance(hexToRgb(a)), luminance(hexToRgb(b)));

/** Near-white and near-black text colours, faintly tinted to suit the palette. */
export function inksFor(palette) {
  const [, c, h] = lch(palette[0]);
  return {
    light: fromLch(0.985, Math.min(c, 0.02), h),
    dark: fromLch(0.2, Math.min(c, 0.045), h),
  };
}
export const isDark = (hex) => lch(hex)[0] < 0.6;

const hueGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Build a four-colour palette from loaded cover images. */
export function extractPalette(images) {
  const cv = document.createElement('canvas');
  cv.width = 28; cv.height = 22;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const pts = [];
  for (const img of images.slice(0, 16)) {
    cx.clearRect(0, 0, 28, 22);
    cx.drawImage(img, 0, 0, 28, 22);
    const d = cx.getImageData(0, 0, 28, 22).data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) pts.push(rgbToLab([d[i], d[i + 1], d[i + 2]]));
  }
  if (pts.length < 20) return null;

  const k = 10;
  let centres = Array.from({ length: k }, (_, i) => pts[Math.floor(((i + 0.5) / k) * pts.length)].slice());
  let counts = [];
  for (let round = 0; round < 12; round++) {
    const sum = centres.map(() => [0, 0, 0]);
    counts = centres.map(() => 0);
    for (const p of pts) {
      let best = 0, bd = Infinity;
      centres.forEach((c, i) => {
        const d = (p[0] - c[0]) ** 2 * 0.6 + (p[1] - c[1]) ** 2 * 4 + (p[2] - c[2]) ** 2 * 4;
        if (d < bd) { bd = d; best = i; }
      });
      counts[best]++;
      for (let j = 0; j < 3; j++) sum[best][j] += p[j];
    }
    centres = centres.map((c, i) => (counts[i] ? sum[i].map((v) => v / counts[i]) : c));
  }
  const list = centres
    .map((c, i) => ({ L: c[0], C: Math.hypot(c[1], c[2]), h: Math.atan2(c[2], c[1]), n: counts[i] / pts.length }))
    .filter((c) => c.n > 0);

  const meanL = list.reduce((s, c) => s + c.L * c.n, 0);
  const vivid = [...list].sort((a, b) => b.C * Math.sqrt(b.n) - a.C * Math.sqrt(a.n));
  const picks = [];
  for (const c of vivid) {
    if (picks.length < 3 && c.C > 0.035 && picks.every((p) => hueGap(p.h, c.h) > 0.45)) picks.push(c);
  }
  const lead = picks[0] || vivid[0];
  while (picks.length < 3) {
    const i = picks.length;
    picks.push({ L: 0.55 + i * 0.12, C: Math.max(0.07, lead.C * 0.8), h: lead.h + i * 0.5 });
  }
  const light = meanL > 0.68;
  const tone = [...list].sort((a, b) => (light ? b.L - a.L : a.L - b.L))[0];
  const baseHue = tone.C > 0.02 ? tone.h : lead.h;
  return [
    light ? fromLch(0.94, 0.025, baseHue) : fromLch(0.2, 0.05, baseHue),
    ...picks.map((p) => fromLch(clamp(p.L, 0.5, 0.82), clamp(p.C * 1.15, 0.08, 0.2), p.h)),
  ];
}
