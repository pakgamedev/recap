// A slide is laid out first as a list of nodes, then painted. Knowing where text sits
// before painting lets the background calm down and the text colour adapt.

import { FONTS, stack } from './themes.js';
import { fitText, drawText, tighten, isRtl } from './text.js';
import { getImage, logo } from './images.js';
import { ORG, pageUrl } from './config.js';
import { roundRect, makeCanvas, blurCanvas } from './backgrounds.js';
import { mix, inksFor } from './color.js';
import { hashString } from './random.js';

/** Urdu needs its own font, tall lines and no letter spacing, which would break the joins. */
export const URDU = { family: '"Noto Nastaliq Urdu"', weight: 700, track: 0, lead: 2 };

/** Draw an image to fill a rectangle, cropping what does not fit. */
export function drawCover(ctx, img, iw, ih, x, y, w, h) {
  const s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s;
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h);
}

export class Scene {
  constructor(state, W, H) {
    this.state = state;
    this.W = W;
    this.H = H;
    this.nodes = [];
    const f = FONTS[state.style.fonts];
    this.fonts = {
      head: { family: stack(f.head), weight: f.hw, track: f.track, lead: f.lead },
      body: { family: stack(f.body), weight: 500, track: 0, lead: 1.36 },
      strong: { family: stack(f.body), weight: 700, track: 0, lead: 1.3 },
    };
    this.caps = !!f.caps;
    this.scaleOf = { head: f.k, body: f.bk || 1, strong: f.bk || 1 };
    // Keep text clear of app controls on 9:16, which cover the top and bottom.
    const tall = H / W > 1.6, wide = W > H;
    const m = wide ? 96 : 84;
    const top = tall ? 250 : wide ? 84 : 84, bottom = tall ? 300 : wide ? 70 : 72;
    this.tall = tall;
    this.wide = wide;
    this.box = { x: m, y: top, w: W - 2 * m, h: H - top - bottom, r: W - m, b: H - bottom };
    this.footY = this.box.b;
    const foot = wide ? 96 : 96;
    this.box.b -= foot;
    this.box.h -= foot;
  }

  /** Measure text. `fill: true` grows it until it is as wide as the box. */
  fit(text, role, opts) {
    const urdu = isRtl(String(text)), font = urdu ? URDU : this.fonts[role];
    const k = this.scaleOf[role] * (urdu ? 0.72 : 1);
    if (this.caps && role === 'head') text = String(text).toUpperCase();
    const o = { ...opts, size: opts.size * k, min: (opts.min ?? opts.size * 0.5) * k };
    let t = fitText(text, font, o);
    if (opts.fill && t.lines.length === 1 && t.w > 0) {
      tighten(t);
      const size = Math.min(t.size * (opts.w / t.w), (opts.fill * t.size) / t.h);
      t = tighten(fitText(text, font, { ...o, w: Infinity, size, min: size }));
    }
    if (urdu && t.lines.length === 1) tighten(t);
    t.boxW = opts.w;
    return t;
  }

  /** Place measured text with its capitals starting at y. Returns the bottom edge. */
  put(t, x, y, { color = 'ink', align = 'left', field = null, project = null, plain = false } = {}) {
    if (!t.lines.length) return y;
    const left = align === 'left' ? x : align === 'right' ? x - t.w : x - t.w / 2;
    this.nodes.push({
      kind: 'text', text: t.text, field, project, quiet: !plain, local: color === 'local',
      rect: { x: left, y: y - t.size * 0.12, w: t.w, h: t.h + t.size * 0.36 },
      draw: (ctx, pal) => { ctx.fillStyle = typeof color === 'function' ? color(pal) : pal[color]; drawText(ctx, t, x, y, align); },
    });
    return y + t.h;
  }

  /** Who made this and where to see the rest. The same on every slide. */
  footer() {
    const { box: b, footY } = this, d = 52, y = footY - d;
    this.mark({ x: b.x, y, w: d, h: d }, (ctx) => { if (logo.img.naturalWidth) ctx.drawImage(logo.img, b.x, y, d, d); });
    const name = this.fit(ORG, 'strong', { w: 400, size: 30, lines: 1 });
    this.put(name, b.x + d + 18, y + (d - name.h) / 2, { color: 'local' });
    const url = this.fit(pageUrl(this.state.year).replace(/^https:\/\/|\/$/g, ''), 'body', { w: 600, size: 27, lines: 1 });
    // Wide slides have pictures down the right side, so everything stays on the left.
    if (this.wide) this.put(url, b.x + d + 18 + name.w + 28, y + (d - url.h) / 2, { color: 'local' });
    else this.put(url, b.r, y + (d - url.h) / 2, { align: 'right', color: 'local' });
  }

  /** Any other mark. */
  mark(rect, draw, extra = {}) {
    this.nodes.push({ kind: 'mark', rect, draw, quiet: false, ...extra });
  }

  cover(project, x, y, w, h, { rot = 0, radius = 8, shadow = 0.35 } = {}) {
    this.nodes.push({
      kind: 'cover', project: project.id, label: project.title, rect: { x, y, w, h }, quiet: false,
      draw: (ctx, pal, px) => {
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate((rot * Math.PI) / 180);
        if (shadow) { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = Math.min(60, w * 0.07) * px; ctx.shadowOffsetY = Math.min(24, w * 0.025) * px; }
        roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(radius, w * 0.04));
        ctx.fillStyle = pal.base;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.clip();
        paintProjectCover(ctx, this.state, project, -w / 2, -h / 2, w, h);
        ctx.restore();
      },
    });
  }
}

/** The loaded cover, or a drawn stand-in with the project's initials. */
export function paintProjectCover(ctx, state, project, x, y, w, h) {
  const im = getImage(project.art);
  if (im.status === 'ok') {
    drawCover(ctx, im.img, im.w, im.h, x, y, w, h);
    // Nearly square art in a wide frame would lose its title, so show all of it over its own blur.
    if (w / h > (im.w / im.h) * 1.42) {
      const small = makeCanvas(w / 8, h / 8), cx = small.getContext('2d', { willReadFrequently: true });
      drawCover(cx, im.img, im.w, im.h, 0, 0, small.width, small.height);
      blurCanvas(small, 2);
      ctx.drawImage(small, x, y, w, h);
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.fillRect(x, y, w, h);
      const iw = (h * im.w) / im.h;
      ctx.drawImage(im.img, x + (w - iw) / 2, y, iw, h);
    }
    return;
  }
  const p = state.style.palette, n = Math.abs(hashString(project.title || project.id));
  const a = p[1 + (n % 3)], b = p[1 + ((n >> 3) % 2 + (n % 3) + 1) % 3];
  ctx.fillStyle = mix(a, p[0], 0.15);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = mix(b, p[0], 0.1);
  ctx.beginPath();
  const cx = x + w * (n % 2 ? 0.86 : 0.14), cy = y + h * 0.95;
  ctx.arc(cx, cy, h * 0.8, 0, 7);
  ctx.fill();
  const initials = (project.title.match(/[\p{L}\p{N}]+/gu) || ['?']).slice(0, 2).map((s) => Array.from(s)[0]).join('').toUpperCase();
  ctx.fillStyle = inksFor(p).light;
  const f = FONTS[state.style.fonts];
  const t = fitText(initials, { family: stack(f.head), weight: f.hw, track: f.track, lead: 1 }, { w: w * 0.8, size: h * 0.42 });
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 12;
  drawText(ctx, t, x + w / 2, y + (h - t.h) / 2, 'center');
  ctx.restore();
}
