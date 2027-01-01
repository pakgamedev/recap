// Text fitting for canvas: wrapping, shrinking, balancing, and mixed scripts.

const measurer = document.createElement('canvas').getContext('2d');
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const LTR = /[A-Za-z\u00c0-\u024f\u0370-\u052f\u3040-\u9fff\uac00-\ud7af]/;
// Scripts that wrap without spaces.
const UNSPACED = /[\u0e00-\u0eff\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uff00-\uffef]/;
const NO_LINE_START = /^[\s、。，．！？：；）」』】〉》ー…!?,.:;)\]}%]/;

export function isRtl(text) {
  for (const ch of text) {
    if (RTL.test(ch)) return true;
    if (LTR.test(ch)) return false;
  }
  return false;
}

const words = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;
const graphemes = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const splitGraphemes = (s) => (graphemes ? Array.from(graphemes.segment(s), (x) => x.segment) : Array.from(s));

export const fontString = (f, size) => `${f.weight} ${size}px ${f.family}`;

export function applyFont(ctx, f, size) {
  ctx.font = fontString(f, size);
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${(f.track || 0) * size}px`;
}

function widthOf(f, size, text) {
  applyFont(measurer, f, size);
  // Trailing letter spacing is not visible.
  return measurer.measureText(text).width - (f.track || 0) * size * ('letterSpacing' in measurer ? 1 : 0);
}

function tokens(line) {
  const out = [];
  for (const part of line.split(/(\s+)/)) {
    if (!part) continue;
    if (UNSPACED.test(part) && words) {
      for (const { segment } of words.segment(part)) {
        if (out.length && NO_LINE_START.test(segment)) out[out.length - 1] += segment;
        else out.push(segment);
      }
    } else if (/^\s+$/.test(part)) {
      if (out.length) out[out.length - 1] += ' ';
    } else out.push(...part.match(/[^-]+-*|-+/g)); // long-hyphenated-names may break after a hyphen
  }
  return out;
}

/** Wrap to a width. `broken` reports that a single word had to be split. */
function wrap(f, size, text, maxW) {
  const lines = [];
  let broken = false;
  for (const para of text.split('\n')) {
    let line = '';
    for (const tok of tokens(para.trim())) {
      if (widthOf(f, size, (line + tok).trimEnd()) <= maxW) { line += tok; continue; }
      if (line) lines.push(line.trimEnd());
      line = tok;
      if (widthOf(f, size, tok.trimEnd()) > maxW) {
        broken = true;
        line = '';
        for (const g of splitGraphemes(tok)) {
          if (line && widthOf(f, size, line + g) > maxW) { lines.push(line); line = ''; }
          line += g;
        }
      }
    }
    lines.push(line.trimEnd());
  }
  return { lines, broken };
}

/**
 * Fit text in a box, shrinking from `size` to `min`, then cutting with an ellipsis.
 * Height is trimmed to the capital letters, so gaps between blocks are exact.
 */
export function fitText(text, font, { w, size, min = size * 0.5, lines: maxLines = 99, h: maxH = Infinity, balance = false }) {
  text = String(text ?? '').replace(/\r/g, '').trim();
  const lead = font.lead || 1.3;
  applyFont(measurer, font, 100);
  const m = measurer.measureText('H');
  const capRatio = (m.actualBoundingBoxAscent || 70) / 100;
  const heightOf = (n, s) => (n ? capRatio * s + (n - 1) * lead * s : 0);
  let s = size, res;
  for (;;) {
    res = wrap(font, s, text, w);
    if (!res.broken && res.lines.length <= maxLines && heightOf(res.lines.length, s) <= maxH) break;
    if (s <= min) break;
    s = Math.max(min, s * 0.95);
  }
  let { lines } = res;
  const room = Math.max(1, Math.min(maxLines, Math.floor((maxH - capRatio * s) / (lead * s)) + 1 || 1));
  if (lines.length > room) {
    lines = lines.slice(0, room);
    const chars = splitGraphemes(lines[room - 1]);
    while (chars.length && widthOf(font, s, chars.join('').trimEnd() + '…') > w) chars.pop();
    lines[room - 1] = chars.join('').trimEnd() + '…';
  } else if (balance && lines.length > 1 && !res.broken && !text.includes('\n')) {
    let lo = w * 0.45, hi = w;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2, t = wrap(font, s, text, mid);
      if (t.broken || t.lines.length > lines.length) lo = mid; else { hi = mid; lines = t.lines; }
    }
  }
  if (!text) lines = [];
  const width = Math.max(0, ...lines.map((l) => widthOf(font, s, l)));
  return { text, lines, font, size: s, w: width, h: heightOf(lines.length, s), cap: capRatio * s, lead: lead * s, rtl: isRtl(text) };
}

/** Use the real ink height of a single line. Some fonts have numerals that hang below the line. */
export function tighten(t) {
  applyFont(measurer, t.font, t.size);
  const m = measurer.measureText(t.lines[0] || '');
  t.cap = m.actualBoundingBoxAscent;
  t.h = t.cap + Math.max(0, m.actualBoundingBoxDescent);
  return t;
}

export function drawText(ctx, t, x, y, align = 'left') {
  ctx.textBaseline = 'alphabetic';
  ctx.direction = t.rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'left';
  applyFont(ctx, t.font, t.size);
  t.lines.forEach((line, i) => {
    const lw = widthOf(t.font, t.size, line);
    const lx = align === 'left' ? x : align === 'right' ? x - lw : x - lw / 2;
    ctx.fillText(line, lx, y + t.cap + i * t.lead);
  });
}
