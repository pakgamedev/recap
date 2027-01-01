// Draws everything the public page needs, and hands it to the local server.

import { renderSlide, ready, legibility } from './render.js';
import { paintBackground, makeCanvas } from './backgrounds.js';
import { paintProjectCover } from './scene.js';
import { applyFont } from './text.js';
import { FONTS, stack } from './themes.js';
import { activeSlides, wallGames, textOf } from './state.js';
import { buildPage, buildSlidePage } from './page.js';
import { mix, isDark } from './color.js';

const toJpg = (canvas, q = 0.9) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('This browser could not create an image.'))), 'image/jpeg', q));
const coversOf = (s) => wallGames(s).map((g) => (c, x, y, w, h) => paintProjectCover(c, s, g, x, y, w, h));

function background(s, w, h, { calm = true, index = 0 } = {}) {
  const c = makeCanvas(w, h), x = c.getContext('2d');
  // Scanlines are drawn by the page itself, where they stay sharp.
  paintBackground(x, w, h, { ...s.style, scan: 0 }, { index, covers: coversOf(s) });
  if (!calm) return { canvas: c };
  const look = legibility(c, w, h, [{ x: 0, y: 0, w, h }], s.style.palette);
  // Patterns have hard edges that compete with text, so they need a stronger veil than colour alone asks for.
  const alpha = Math.max(look.alpha, { truck: 0.9, geometric: 0.9, wall: 0.86, waves: 0.55, mesh: 0.3 }[s.style.bg] || 0);
  x.globalAlpha = alpha;
  x.fillStyle = look.veil;
  x.fillRect(0, 0, w, h);
  // Choose the text colours again, now against the calmed picture.
  const { pal } = legibility(c, w, h, [{ x: 0, y: 0, w, h }], s.style.palette);
  return { canvas: c, pal, base: alpha > 0.5 ? look.veil : mix(s.style.palette[0], look.veil, isDark(s.style.palette[0]) ? 0.3 : 0) };
}

/** Pictures and measurements that buildPage() asks for. `url` turns a drawing into an address. */
async function pageArt(s, url) {
  await ready(s);
  const wide = background(s, 1600, 1000), tall = background(s, 900, 1600, { index: 1 });
  const f = FONTS[s.style.fonts], font = { family: stack(f.head), weight: f.hw, track: f.track };
  const m = makeCanvas(1, 1).getContext('2d');
  applyFont(m, font, 100);
  const cover = activeSlides(s).find((x) => x.type === 'cover'), year = (cover && textOf(cover, 'year')) || String(s.year);
  const width = (t) => m.measureText(t).width / 100, half = /^\d{4}$/.test(year) ? Math.max(width(year.slice(0, 2)), width(year.slice(2))) : width(year);
  const art = { pal: wide.pal, base: wide.base, year: { full: width(year), half, cap: m.measureText('H').actualBoundingBoxAscent / 100 }, wall: null, band: null };
  art.bgWide = await url('bg-wide', await toJpg(wide.canvas, 0.86));
  art.bgTall = await url('bg-tall', await toJpg(tall.canvas, 0.86));
  const covers = coversOf(s);
  if (s.style.yearArt && covers.length > 5) {
    const c = makeCanvas(2000, 1250), x = c.getContext('2d');
    paintBackground(x, 2000, 1250, { ...s.style, bg: 'wall', scale: 0.46, tilt: -12, overlap: 0, blur: 0, gradient: 0, grain: 0 }, { covers });
    x.globalCompositeOperation = 'screen';
    x.globalAlpha = 0.24;
    x.fillStyle = wide.pal.accent;
    x.fillRect(0, 0, 2000, 1250);
    art.wall = await url('wall', await toJpg(c, 0.84));
  }
  // A strip of the pattern at full strength opens each part. The site gradient has nothing to show there.
  if (s.style.bg !== 'site') art.band = await url('band', await toJpg(background(s, 1920, 300, { calm: false }).canvas, 0.88));
  return art;
}

let old = [];
/** Draws the page as it is now. The server then shows it at /preview/<year>/. */
export async function previewPage(s) {
  const made = [];
  const art = await pageArt(s, async (_, blob) => { const u = URL.createObjectURL(blob); made.push(u); return u; });
  await post(s, 'preview', buildPage(s, art));
  // The frame still shows the last version, so its pictures go one round later.
  old.forEach((u) => URL.revokeObjectURL(u));
  old = made;
}

const post = async (s, what, body) => {
  const r = await fetch(`/api/${s.year}/${what}`, { method: 'POST', headers: { 'X-Recap': '1' }, body });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error);
  return d;
};

export async function publish(state, progress) {
  // Work on a copy, so edits made while this runs cannot mix two versions.
  const s = structuredClone(state), slides = activeSlides(s);
  if (!slides.length || slides[0].type !== 'cover') throw new Error('The first slide has to be a cover that is turned on.');
  const put = (path, body) => post(s, `publish/file?path=${encodeURIComponent(path)}`, body);
  progress('Loading pictures…');
  await post(s, 'publish/start');
  const art = await pageArt(s, async (name, blob) => { await put(`img/${name}.jpg`, blob); return `img/${name}.jpg`; });
  const canvas = document.createElement('canvas'), small = document.createElement('canvas');
  for (const [index, slide] of slides.entries()) {
    progress(`Drawing slide ${index + 1} of ${slides.length}…`);
    for (const [dir, size] of [['feed', '1080x1350'], ['tall', '1080x1920']]) {
      renderSlide(canvas, s, slide, { index, size });
      await put(`slides/${dir}/${slide.id}.jpg`, await toJpg(canvas, 0.91));
      small.width = 360;
      small.height = Math.round((360 * canvas.height) / canvas.width);
      const x = small.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(canvas, 0, 0, small.width, small.height);
      await put(`slides/thumb/${dir}-${slide.id}.jpg`, await toJpg(small, 0.84));
    }
    renderSlide(canvas, s, slide, { index, size: '1920x1008', px: 0.625 });
    await put(`slides/link/${slide.id}.jpg`, await toJpg(canvas, 0.9));
    await put(`s/${slide.id}/index.html`, buildSlidePage(s, slide));
  }
  progress('Putting the page together…');
  await put('index.html', buildPage(s, art));
  return post(s, 'publish/finish');
}
