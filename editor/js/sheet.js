// A bare page that draws every slide at one size. Handy for checking a theme at a glance:
// /editor/sheet.html?year=2026&size=1080x1350&theme=truck
import { renderSlide, ready } from './render.js';
import { normalize, activeSlides } from './state.js';
import { applyTheme } from './themes.js';
import { useYear } from './images.js';
import { SIZES } from './config.js';

const q = new URLSearchParams(location.search), year = q.get('year');
const s = normalize(await (await fetch(`/api/${year}`)).json());
useYear(s.year);
if (q.get('theme')) applyTheme(s.style, q.get('theme'));
const size = q.get('size') || s.size, only = q.get('only')?.split(','), scale = +q.get('k') || 0.35;
await ready(s);
activeSlides(s).forEach((slide, index) => {
  if (only && !only.includes(slide.id)) return;
  const c = document.createElement('canvas');
  renderSlide(c, s, slide, { index, size, px: Math.min(1, scale * devicePixelRatio) });
  c.style.width = `${SIZES[size].w * scale}px`;
  document.body.append(c);
});
document.title = 'done';
