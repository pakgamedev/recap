// What goes where on each slide. Sizes are in slide pixels; every format has a short
// side of about 1000, so type keeps its size and only the arrangement changes.

import qrcode from '../vendor/qrcode.js';
import { getImage } from './images.js';
import { roundRect, paintBackground, makeCanvas } from './backgrounds.js';
import { paintProjectCover } from './scene.js';
import { applyFont } from './text.js';
import { textOf, gamesOf, itemsOf, wallGames, rowsOf, statsOf, growthOf, commas, PAD } from './state.js';

/** Steam's header picture, the shape most game art comes in. */
const ASPECT = 460 / 215;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const shapeOf = (game, lo = 1.5, hi = ASPECT) => { const im = getImage(game.art); return im.status === 'ok' ? clamp(im.w / im.h, lo, hi) : ASPECT; };

/* ---- shared pieces ---- */

/**
 * Text blocks stacked with gaps. Measure first, then place: stack.h is the height.
 * Every entry is [text, role, fit options, gap above, put options].
 */
function stackOf(sc, w, entries) {
  const list = entries.filter((e) => String(e[0]).trim()).map(([text, role, o, gap, put]) => ({ t: sc.fit(text, role, { w, ...o }), gap, put }));
  list.forEach((e, i) => { if (!i) e.gap = 0; });
  return {
    w: Math.max(0, ...list.map((e) => e.t.w)),
    h: list.reduce((a, e) => a + e.gap + e.t.h, 0),
    put(x, y) { for (const e of list) y = sc.put(e.t, x, y + e.gap, e.put); return y; },
  };
}

/** Number, title and text: the words of most slides. */
function words(sc, slide, w, { capH = 250, title = 62, body = 37, h = Infinity } = {}) {
  const f = (k) => textOf(slide, k);
  for (let k = 1; ; k *= 0.93) {
    const s = stackOf(sc, w, [
      [f('number'), 'head', { size: 200, lines: 1, fill: capH * k }, 0, { color: 'accent', field: 'number' }],
      [f('label'), 'head', { size: 58 * k, min: 30, lines: 1 }, 40 * k, { field: 'label' }],
      [f('title'), 'head', { size: title * k, min: 30, lines: 3, balance: true }, 64 * k, { field: 'title', color: f('number') ? 'accentText' : 'ink' }],
      [f('body'), 'body', { size: body * Math.max(k, 0.8), min: 24, lines: 6, balance: true }, 46 * k, { field: 'body' }],
    ]);
    if (s.h <= h || k < 0.45) return s;
  }
}

/** Covers packed edge to edge so they fill a rectangle exactly. */
function mosaic(sc, list, x, y, w, h, gap = 8) {
  const n = list.length;
  if (!n) return;
  let best = null;
  for (let r = 1; r <= n; r++) {
    const rh = (h - gap * (r - 1)) / r, cw = (w - gap * (n / r - 1)) / (n / r);
    const off = Math.abs(Math.log(cw / rh / ASPECT));
    if (!best || off < best.off) best = { r, rh, off };
  }
  const { r, rh } = best;
  for (let j = 0, i = 0; j < r; j++) {
    const k = Math.floor(n / r) + (j < n % r ? 1 : 0), cw = (w - gap * (k - 1)) / k;
    for (let c = 0; c < k; c++, i++) sc.cover(list[i], x + c * (cw + gap), y + j * (rh + gap), cw, rh, { shadow: 0, radius: 0 });
  }
}

/** The year, cut out of a wall of every game in the recap. */
function yearArt(sc, lines, x, y, w, capH, field) {
  const { state, W, H } = sc, covers = wallGames(state), gap = capH * 0.13;
  const ts = lines.map((l) => sc.fit(l, 'head', { w, size: 400, min: 20, lines: 1, fill: capH }));
  // Both halves share one size, so their edges line up.
  const size = Math.min(...ts.map((t) => t.size));
  let cy = y;
  const rows = ts.map((t) => { const u = sc.fit(t.text, 'head', { w: Infinity, size: size / sc.scaleOf.head, min: 1, lines: 1 }); const row = { u, y: cy }; cy += u.cap + gap; return row; });
  const width = Math.max(...rows.map((r) => r.u.w)), bottom = cy - gap;
  sc.nodes.push({
    kind: 'text', text: lines.join(''), field, quiet: true, rect: { x, y, w: width, h: bottom - y },
    draw: (ctx, pal, px) => {
      const cv = makeCanvas(W * px, H * px), c = cv.getContext('2d');
      c.scale(cv.width / W, cv.height / H);
      const word = (k, paint) => rows.forEach((r) => { applyFont(k, r.u.font, r.u.size); k.textBaseline = 'alphabetic'; paint(k, r.u.lines[0], x, r.y + r.u.cap); });
      if (state.style.yearArt && covers.length > 5) {
        const s = state.style;
        paintBackground(c, W, H, { ...s, bg: 'wall', scale: clamp(capH / 900, 0.3, 0.52), tilt: -12, overlap: 0, blur: 0, gradient: 0, grain: 0 },
          { px, covers: covers.map((p) => (k, a, b, cw, ch) => paintProjectCover(k, state, p, a, b, cw, ch)) });
        // Lift the dark covers a little, so the numerals keep their shape on a dark slide.
        c.globalCompositeOperation = 'screen';
        c.globalAlpha = 0.3;
        c.fillStyle = pal.accent;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      } else { c.fillStyle = pal.accent; c.fillRect(0, 0, W, H); }
      c.globalCompositeOperation = 'destination-in';
      const mask = makeCanvas(cv.width, cv.height), m = mask.getContext('2d');
      m.scale(mask.width / W, mask.height / H);
      word(m, (k, t, tx, ty) => k.fillText(t, tx, ty));
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(mask, 0, 0);
      ctx.drawImage(cv, 0, 0, W, H);
    },
  });
  return bottom;
}
const halves = (t) => (/^\d{4}$/.test(t) ? [t.slice(0, 2), t.slice(2)] : [t]);

/** QR code, always dark on white, so phones can read it. */
function qr(sc, url, x, bottom, d) {
  const code = qrcode(0, 'M');
  code.addData(url);
  code.make();
  const n = code.getModuleCount(), pad = 3, m = Math.floor(d / (n + pad * 2)), size = m * (n + pad * 2), y = bottom - size;
  sc.mark({ x, y, w: size, h: size }, (ctx) => {
    ctx.fillStyle = '#fff';
    roundRect(ctx, x, y, size, size, 14);
    ctx.fill();
    ctx.fillStyle = '#111';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (code.isDark(r, c)) ctx.fillRect(x + (c + pad) * m, y + (r + pad) * m, m, m);
  }, { label: `QR code for ${url}` });
  return size;
}

function pad(ctx, x, y, r) {
  r *= 1.18;
  ctx.save();
  ctx.translate(x - r, y - r);
  ctx.scale(r / 12, r / 12);
  ctx.fill(new Path2D(PAD), 'evenodd');
  ctx.restore();
}

export function star(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.42 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

/** One winner: art with the result, the game and who made it. Returns its height. */
function credit(sc, item, w, { big = 50 } = {}) {
  return stackOf(sc, w, [
    [item.label, 'strong', { size: big * 0.62, min: 22, lines: 1 }, 0, { color: 'accentText', project: item.game.id }],
    [item.game.title, 'head', { size: big, min: 26, lines: 2 }, 22, { project: item.game.id }],
    [[item.game.studio, item.note].filter(Boolean).join('. '), 'body', { size: big * 0.6, min: 22, lines: 2 }, 20, { project: item.game.id }],
  ]);
}

/* ---- slides ---- */

const LAYOUTS = {
  cover(sc, slide) {
    const { box: b, wide, tall } = sc;
    const title = sc.fit(textOf(slide, 'title'), 'head', { w: b.w, size: wide ? 92 : 88, min: 44, lines: 2, balance: true });
    const room = b.h - title.h - (wide ? 60 : 78), year = textOf(slide, 'year');
    const lines = wide ? [year] : halves(year);
    const capH = wide ? room : (room - (lines.length - 1) * 50) / lines.length;
    const bottom = yearArt(sc, lines, b.x, b.y, b.w, wide ? capH : Math.min(capH, 490), 'year');
    sc.put(title, b.x, wide ? b.b - title.h : Math.min(b.b - title.h, bottom + 90), { field: 'title' });
  },

  number(sc, slide) {
    const { state: s, box: b, wide, tall, W, H } = sc, list = gamesOf(s, slide);
    if (wide) {
      const tw = list.length ? 760 : b.w, t = words(sc, slide, tw, { capH: 240, title: 56, body: 34, h: b.h });
      t.put(b.x, b.y + (b.h - t.h) / 2);
      mosaic(sc, list, b.x + tw + 90, 0, W - b.x - tw - 90, H);
      return;
    }
    const t = words(sc, slide, b.w, { capH: tall ? 290 : 230, h: b.h * (list.length ? 0.66 : 1) });
    const y = b.b - t.h - (tall ? 20 : 0);
    t.put(b.x, y);
    mosaic(sc, list, 0, 0, W, y - (tall ? 90 : 70));
  },

  spotlight(sc, slide) {
    const { state: s, box: b, wide, tall, W, H } = sc, item = itemsOf(s, slide)[0];
    if (!item) return words(sc, slide, b.w, { h: b.h }).put(b.x, b.y);
    if (wide) {
      const tw = 780, t = words(sc, slide, tw, { capH: 190, title: 60, body: 34, h: b.h });
      t.put(b.x, b.y + (b.h - t.h) / 2);
      const w = W - b.x - tw - 80, h = w / shapeOf(item.game, 1.2);
      sc.cover(item.game, W - w, (H - h) / 2, w, h, { radius: 0, shadow: 0.5 });
      return;
    }
    const t = words(sc, slide, b.w, { capH: tall ? 250 : 215, title: 72, h: b.h - 420 });
    const h = Math.min(W / shapeOf(item.game, 1.2), H * 0.5), y = b.b - t.h - (tall ? 60 : 0);
    t.put(b.x, y);
    sc.cover(item.game, 0, Math.max(0, y - (tall ? 100 : 80) - h), W, h, { radius: 0, shadow: 0.5 });
  },

  games(sc, slide) {
    const { state: s, box: b, wide, tall, W } = sc, items = itemsOf(s, slide).slice(0, 4), n = items.length;
    const head = stackOf(sc, b.w, [
      [textOf(slide, 'title'), 'head', { size: wide ? 80 : 84, min: 44, lines: 3, balance: true }, 0, { field: 'title' }],
      [textOf(slide, 'body'), 'body', { size: 36, min: 26, lines: 3, balance: true }, 46, { field: 'body' }],
    ]);
    const top = head.put(b.x, b.y) + (tall ? 84 : 62), room = b.b - top;
    if (!n) return;
    if (wide) {
      const gap = 60, cw = (b.w - gap * (n - 1)) / n, cs = items.map((i) => credit(sc, i, cw));
      const th = Math.max(...cs.map((c) => c.h)) + 30, ch = Math.min(room - th, cw / ASPECT), w = Math.min(cw, ch * ASPECT);
      items.forEach((i, k) => { const x = b.x + k * (cw + gap); sc.cover(i.game, x, top, w, ch); cs[k].put(x, top + ch + 30); });
      return;
    }
    const gap = tall ? 76 : 50, cs = items.map((i) => credit(sc, i, n > 2 ? b.w * 0.44 : b.w, { big: n > 2 ? 40 : 50 }));
    if (n > 2) {
      const rh = (room - gap * (n - 1)) / n, cw = b.w * 0.5, ch = Math.min(rh, cw / ASPECT);
      items.forEach((i, k) => { const y = top + k * (rh + gap) + (rh - ch) / 2; sc.cover(i.game, b.x, y, cw, ch); cs[k].put(b.x + cw + b.w * 0.06, y + (ch - cs[k].h) / 2); });
      return;
    }
    // Two pictures run off opposite edges of the slide.
    const texts = cs.reduce((a, c) => a + c.h + 28, 0), ch = Math.min((room - texts - gap * (n - 1)) / n, (W - b.x) / ASPECT);
    let y = top;
    items.forEach((i, k) => {
      const w = Math.min(W - b.x, ch * shapeOf(i.game, 1.9)), x = k % 2 ? b.x : W - w;
      sc.cover(i.game, x, y, w, ch, { radius: 0 });
      cs[k].put(k % 2 ? b.x : Math.min(x, b.r - cs[k].w), y + ch + 28);
      y += ch + 28 + cs[k].h + gap;
    });
  },

  winners(sc, slide) {
    const { state: s, box: b, wide, tall } = sc, items = itemsOf(s, slide).slice(0, 14);
    const em = getImage(slide.emblem), eh = wide ? 190 : tall ? 220 : 180, ew = em.status === 'ok' ? (eh * em.w) / em.h : 0;
    const head = stackOf(sc, b.w - (ew ? ew + 50 : 0), [
      [textOf(slide, 'title'), 'head', { size: wide ? 66 : 70, min: 40, lines: 2, balance: true }, 0, { field: 'title' }],
      [textOf(slide, 'body'), 'body', { size: 33, min: 24, lines: 3 }, 42, { field: 'body' }],
    ]);
    if (ew) sc.mark({ x: b.r - ew, y: b.y - 10, w: ew, h: eh }, (ctx) => ctx.drawImage(em.img, b.r - ew, b.y - 10, ew, eh), { label: 'Awards logo', quiet: true });
    const top = Math.max(head.put(b.x, b.y), b.y + (ew ? eh - 10 : 0)) + (tall ? 64 : 40);
    const cols = wide ? 2 : 1, rows = Math.ceil(items.length / cols), colGap = 80, cw = (b.w - colGap * (cols - 1)) / cols;
    const rh = Math.min((b.b - top) / Math.max(1, rows), 150), ch = Math.min(rh - 12, 112), iw = ch * ASPECT;
    items.forEach((i, k) => {
      const x = b.x + Math.floor(k / rows) * (cw + colGap), y = top + (k % rows) * rh;
      sc.cover(i.game, x, y, iw, ch, { radius: 5, shadow: 0.25 });
      const tx = x + iw + 28, tw = cw - iw - 28, z = clamp(ch * 0.46, 24, 42);
      const t = sc.fit(i.game.title, 'head', { w: tw, size: z, min: 20, lines: 1 }), small = { size: z * 0.78, min: 15, lines: 1 };
      let a, d;
      // Award and maker share a line, so both shrink together until they fit.
      do { a = sc.fit(i.label, 'strong', { w: tw, ...small }); d = sc.fit(i.game.studio, 'body', { w: tw, ...small }); small.size *= 0.96; } while (a.w + d.w + 22 > tw && small.size > 15);
      const gap = z * 0.5, ty = y + (ch - t.h - gap - a.h) / 2, line = sc.put(t, tx, ty, { project: i.game.id }) + gap;
      sc.put(a, tx, line, { project: i.game.id, color: 'accentText' });
      sc.put(d, tx + a.w + 22, line, { project: i.game.id });
    });
  },

  jam(sc, slide) {
    const { state: s, box: b, wide, tall, W, H } = sc, items = itemsOf(s, slide).slice(0, 3), stats = statsOf(slide);
    const tw = wide ? b.w * 0.46 : b.w, f = (k) => textOf(slide, k);
    const head = stackOf(sc, tw, [
      [f('when'), 'strong', { size: 36, min: 26, lines: 1 }, 0, { field: 'when', color: 'accentText' }],
      [f('title'), 'head', { size: items.length > 1 && !wide ? 84 : 98, min: 48, lines: 3, balance: true }, 40, { field: 'title' }],
      [f('body'), 'body', { size: 38, min: 26, lines: 3, balance: true }, 50, { field: 'body' }],
    ]);
    const statRow = (x, y, w) => stats.slice(0, 3).reduce((low, [n, l], i) => {
      const cx = x + (i * w) / Math.min(3, stats.length), c = w / Math.min(3, stats.length) - 24;
      const nb = sc.put(sc.fit(n, 'head', { w: c, size: 112, lines: 1 }), cx, y, { color: 'accent', field: 'stats' });
      return Math.max(low, sc.put(sc.fit(l, 'strong', { w: c, size: 34, min: 22, lines: 1 }), cx, nb + 24, { field: 'stats' }));
    }, y);
    const podium = (x, y, w, h) => {
      const [first, ...rest] = items;
      if (!first) return;
      const c1 = credit(sc, first, w, { big: rest.length ? 50 : 62 }), half = (w - 36) / 2;
      const cr = rest.map((i) => credit(sc, i, half, { big: 36 })), rt = Math.max(0, ...cr.map((c) => c.h));
      const space = h - c1.h - 30 - (rest.length ? rt + 24 + 48 : 0);
      const ratio = rest.length ? 0.66 : 1, h1 = Math.min(space * ratio, w / shapeOf(first.game, rest.length ? 1.7 : 1.26)), w1 = rest.length ? w : Math.min(w, h1 * shapeOf(first.game, 1.26));
      const y0 = y + (rest.length ? 0 : Math.max(0, space - h1) / 2);
      sc.cover(first.game, x, y0, w1, h1, { radius: 10 });
      let cy = c1.put(x, y0 + h1 + 30) + 48;
      const h2 = Math.min(space - h1, half / 1.4);
      rest.forEach((i, k) => { const rx = x + k * (half + 36); sc.cover(i.game, rx, cy, half, h2, { radius: 8 }); cr[k].put(rx, cy + h2 + 24); });
    };
    if (wide) {
      const th = head.h + (stats.length ? 210 : 0), y = head.put(b.x, b.y + (b.h - th) / 2);
      if (stats.length) statRow(b.x, y + 60, tw);
      podium(b.x + tw + 110, b.y - 10, b.w - tw - 110, H - b.y - 60);
      return;
    }
    let y = head.put(b.x, b.y) + (tall ? 66 : 48);
    if (stats.length) y = statRow(b.x, y, b.w) + (tall ? 66 : 48);
    if (items.length < 2) { podium(b.x, y, b.w, b.b - y); return; }
    // Winner in a wide row, the others side by side below it.
    const room = b.b - y, rest = items.slice(1), gap = tall ? 56 : 40, h1 = Math.min((room - gap) * 0.62, 380), h2 = Math.min(room - gap - h1, 230);
    const side = (i, x, cy, w, h, big) => {
      const cw = Math.min(h * shapeOf(i.game, 1.26, 1.7), w * 0.56);
      sc.cover(i.game, x, cy, cw, h, { radius: 10 });
      const c = credit(sc, i, w - cw - 28, { big });
      c.put(x + cw + 28, cy + (h - c.h) / 2);
    };
    side(items[0], b.x, y, b.w, h1, 66);
    rest.forEach((i, k) => side(i, b.x + k * ((b.w + 32) / rest.length), y + h1 + gap, (b.w - 32 * (rest.length - 1)) / rest.length, h2, 36));
  },

  growth(sc, slide) {
    const { box: b, wide, tall } = sc, g = growthOf(slide), f = (k) => textOf(slide, k);
    const tw = wide ? 760 : b.w;
    const t = stackOf(sc, tw, [
      [commas(f('to')), 'head', { size: 200, lines: 1, fill: wide ? 220 : tall ? 260 : 220 }, 0, { color: 'accent', field: 'to' }],
      [f('label'), 'head', { size: 58, min: 30, lines: 1 }, 34, { field: 'label' }],
      [f('title'), 'head', { size: 62, min: 36, lines: 2, balance: true }, 64, { field: 'title', color: 'accentText' }],
      [f('body'), 'body', { size: 37, min: 26, lines: 4, balance: true }, 46, { field: 'body' }],
    ]);
    const x = wide ? b.x + tw + 100 : b.x, w = wide ? b.w - tw - 100 : b.w;
    const legend = g.legend.trim() ? sc.fit(g.legend, 'body', { w, size: 30, min: 22, lines: 3, balance: true }) : null;
    const y0 = b.y, h = (wide ? b.h : b.h - t.h - (tall ? 110 : 76)) - (legend ? legend.h + 40 : 0);
    // The largest stars that fit.
    let best = { c: 0, cols: 1 };
    for (let cols = 1; cols <= g.total; cols++) { const c = Math.min(w / cols, h / Math.ceil(g.total / cols)); if (c > best.c) best = { c, cols }; }
    const { c, cols } = best, rows = Math.ceil(g.total / cols);
    const gh = rows * c, sy = y0 + (h - gh) / 2;
    const shape = slide.mark === 'pad' ? pad : star;
    sc.mark({ x, y: sy, w: cols * c, h: gh }, (ctx, pal) => {
      for (let i = 0; i < g.total; i++) { ctx.fillStyle = i < g.old ? pal.ink : pal.accent; shape(ctx, x + (i % cols + 0.5) * c, sy + (Math.floor(i / cols) + 0.53) * c, c * 0.46); }
    }, { quiet: true, label: g.legend || `${f('to')} ${f('label')}` });
    if (legend) sc.put(legend, x, sy + gh + 30, { field: 'legend' });
    t.put(b.x, wide ? b.y + (b.h - t.h) / 2 : b.b - t.h);
  },

  summary(sc, slide) {
    const { box: b, wide, tall } = sc, rows = rowsOf(slide).slice(0, 8), year = textOf(slide, 'year');
    const lw = wide ? b.w * 0.4 : b.w;
    const bottom = yearArt(sc, [year], b.x, b.y, lw, wide ? 330 : 400, 'year');
    const title = sc.fit(textOf(slide, 'title'), 'head', { w: lw, size: wide ? 62 : 58, min: 34, lines: 3, balance: true });
    const ty = sc.put(title, b.x, bottom + 46, { field: 'title' });
    const x = wide ? b.x + lw + 110 : b.x, w = wide ? b.w - lw - 110 : b.w, y = wide ? b.y : ty + (tall ? 84 : 56);
    const rh = Math.min((b.b - y) / Math.max(1, rows.length), 150), off = wide ? (b.h - rh * rows.length) / 2 : 0;
    // One number size for the whole column, set by the longest.
    const nums = rows.map(([n]) => sc.fit(n, 'head', { w: w * 0.42, size: Math.min(100, rh * 0.62), lines: 1, min: 20 })), size = Math.min(...nums.map((n) => n.size)) / sc.scaleOf.head;
    const fit = rows.map(([n]) => sc.fit(n, 'head', { w: w * 0.5, size, min: size, lines: 1 })), nw = Math.max(0, ...fit.map((n) => n.w)) + 34;
    rows.forEach(([, label], i) => {
      const cy = y + off + (i + 0.5) * rh;
      sc.put(fit[i], x, cy - fit[i].h / 2, { color: 'accent', field: 'rows' });
      const l = sc.fit(label, 'strong', { w: w - nw, size: 35, min: 22, lines: 2 });
      sc.put(l, x + nw, cy - l.h / 2, { field: 'rows' });
    });
  },

  closing(sc, slide) {
    const { box: b, wide, tall } = sc, f = (k) => textOf(slide, k), link = (slide.link || '').replace(/^https?:\/\/|\/$/g, '');
    const t = stackOf(sc, wide ? b.w * 0.72 : b.w, [
      [f('title'), 'head', { size: wide ? 170 : 180, min: 70, lines: 4, h: b.h * 0.56, balance: true }, 0, { field: 'title', color: 'accent' }],
      [f('body'), 'body', { size: 46, min: 30, lines: 5, balance: true }, 72, { field: 'body' }],
    ]);
    t.put(b.x, b.y);
    if (!link) return;
    const d = tall ? 300 : 240, size = qr(sc, slide.link, wide ? b.r - d : b.x, b.b, d);
    const url = sc.fit(link, 'strong', { w: b.w - size - 50, size: 54, min: 28, lines: 2 });
    sc.put(url, wide ? b.x : b.x + size + 44, b.b - (wide ? url.h : (size + url.h) / 2));
  },
};

export function layout(sc, slide) {
  LAYOUTS[slide.type](sc, slide);
  sc.footer();
}
