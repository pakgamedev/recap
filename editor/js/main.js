// The editor shell: top bar, preview, strip of slides and side panel.

import { h, svg, iconButton, setupTooltips, sortable, toast } from './ui.js';
import { store, ui, undo, canUndo, reset, onChange, api, saveNow, saveOnExit, unsaved } from './store.js';
import { TYPES, normalize, nextYear, activeSlides, nameOf } from './state.js';
import { SIZES, ORG } from './config.js';
import { useYear, onImage } from './images.js';
import { renderSlide, describe, fontsReady, allFontsReady } from './render.js';
import { buildPanel, moveSlide, setArt } from './panels.js';
import { previewPage, publish } from './publish.js';

const app = document.getElementById('app');
const $ = (q) => app.querySelector(q);
const TABS = [['slide', 'square-pen', 'Slide'], ['games', 'gamepad-2', 'Games'], ['recap', 'settings', 'Recap'], ['style', 'palette', 'Style']];

function buildShell() {
  const side = (cls, d, label) => h(`div.frame.side.${cls}`, { onclick: () => step(d), 'data-tip': label }, h('canvas', { 'aria-hidden': 'true' }));
  app.replaceChildren(h('div.editor', {},
    h('div.top'),
    h('main.stage', {}, side('prev', -1, 'Previous slide'), h('div.frame.current', {}, h('canvas', { role: 'img' }), h('div.spots', {})), side('next', 1, 'Next slide'),
      h('iframe.page-view', { title: 'The page as visitors see it', hidden: true })),
    h('nav.film', { 'aria-label': 'Slides' }),
    h('aside.side-col', { 'aria-label': 'Editing' }, h('div.tabs', { role: 'tablist' }), h('div.panel', { role: 'tabpanel' }))));
  new ResizeObserver(() => { if (store.s) place(); }).observe($('.stage'));
}

const current = () => store.s.slides.find((x) => x.id === ui.slide) || activeSlides(store.s)[0] || store.s.slides[0];
/** Place in the strip. Slides that are off sit where they would appear. */
const indexOf = (slide) => {
  const on = activeSlides(store.s), i = on.indexOf(slide);
  return i >= 0 ? i : store.s.slides.slice(0, store.s.slides.indexOf(slide)).filter((x) => x.on).length;
};
function step(d) { const on = activeSlides(store.s), to = on[indexOf(current()) + d]; if (to) pick(to.id); }
function pick(id) {
  ui.slide = id;
  if (ui.view === 'page') $('.page-view').contentDocument?.getElementById(id)?.scrollIntoView();
  refresh({ panel: ui.tab === 'slide' });
  setTimeout(() => $('.thumb[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), 160);
}

/* Screen updates: the preview on the next frame, thumbnails and the page once things are quiet. */
let frame = 0, slow = 0, want = {};
function refresh(what = {}) {
  want.panel ||= what.panel;
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    const w = want;
    want = {};
    drawTop();
    drawStage();
    if (w.panel) drawPanel();
    clearTimeout(slow);
    slow = setTimeout(() => { drawFilm(); drawPage(); }, $('.film').childElementCount ? 200 : 0);
  });
}

let fontKey = '';
function ensureFonts() {
  const s = store.s, key = s.style.fonts + [...new Set(JSON.stringify([s.games.map((g) => [g.title, g.studio]), s.slides]))].sort().join('');
  if (key === fontKey) return;
  fontKey = key;
  fontsReady(s).then(() => refresh({}));
}

function drawTop() {
  const s = store.s, keep = document.activeElement?.dataset?.k, newest = Math.max(...ui.years);
  const view = (key, label) => h('button', { type: 'button', 'aria-pressed': String(ui.view === key), 'data-k': `v-${key}`, onclick: () => { ui.view = key; pageKey = ''; refresh({}); } }, label);
  $('.top').replaceChildren(
    h('div.who', {}, h('div.brand', {}, h('img', { src: 'page/logo.png', alt: '' }), h('span', {}, `${ORG} recap`)),
      h('select', { 'aria-label': 'Year', 'data-k': 'year', onchange: (e) => (e.target.value === 'new' ? startYear(newest + 1) : openYear(+e.target.value)) },
        ui.years.map((y) => h('option', { value: y, selected: y === s.year }, String(y))), h('option', { value: 'new' }, `Start ${newest + 1}`))),
    h('div.swap', { role: 'group', 'aria-label': 'Preview' }, view('slides', 'Slides'), view('page', 'Page')),
    ui.view === 'slides'
      ? h('div.row', { role: 'group', 'aria-label': 'Size' }, Object.entries(SIZES).map(([key, z]) => {
        const k = 20 / Math.max(z.w, z.h), label = `${z.name}, ${z.w}×${z.h}: ${z.use}`;
        return h('button.ib', { type: 'button', 'aria-pressed': String(s.size === key), 'aria-label': label, 'data-tip': label, 'data-k': `z-${key}`, onclick: () => { s.size = key; refresh({ panel: ui.tab === 'style' }); } }, h('span.shape', { style: `width:${Math.round(z.w * k)}px;height:${Math.round(z.h * k)}px` }));
      }))
      : h('div.row', { role: 'group', 'aria-label': 'Screen' }, [['desktop', 'monitor', 'Wide screen'], ['phone', 'smartphone', 'Phone']].map(([key, icon, label]) => iconButton(icon, label, () => { ui.device = key; refresh({}); }, { pressed: ui.device === key, k: `d-${key}` }))),
    h('div.spring'),
    h(`span.saved${ui.saved.startsWith('Not') ? '.bad' : ''}`, { role: 'status' }, ui.saved),
    iconButton('undo-2', 'Undo', undo, { disabled: !canUndo(), k: 'undo' }),
    ui.published.includes(s.year) && h('a.ib', { href: `/recap/${s.year}/`, target: '_blank', 'aria-label': 'Open the published page on this computer', 'data-tip': 'Open the published page on this computer' }, svg('globe')),
    h('button.save.main', { type: 'button', disabled: !!ui.busy, 'data-k': 'publish', 'data-tip': 'Build the finished page into docs. It goes online when you push.', onclick: publishNow }, svg('upload'), h('span', {}, ui.busy || 'Publish')));
  if (keep) $(`.top [data-k="${keep}"]`)?.focus({ preventScroll: true });
}

function place() {
  const stage = $('.stage'), { w: W, h: H } = SIZES[store.s.size], sw = stage.clientWidth, sh = stage.clientHeight, pad = sh < 420 ? 10 : 24;
  const k = Math.min((sh - pad * 2) / H, ((sw - pad * 2) * (sw > 700 ? 0.86 : 1)) / W);
  const w = Math.round(W * k), ht = Math.round(H * k), x = Math.round((sw - w) / 2), y = Math.round((sh - ht) / 2);
  const at = (sel, left) => { $(sel).style.cssText = `width:${w}px;height:${ht}px;left:${left}px;top:${y}px`; };
  at('.current', x);
  at('.prev', x - w - 10);
  at('.next', x + w + 10);
  return k;
}

function drawStage() {
  const s = store.s, slide = current(), index = indexOf(slide), page = ui.view === 'page';
  $('.page-view').hidden = !page;
  $('.page-view').classList.toggle('phone', ui.device === 'phone');
  for (const f of app.querySelectorAll('.stage .frame')) f.hidden = page;
  if (page) return;
  ensureFonts();
  const k = place(), canvas = $('.current canvas'), nodes = renderSlide(canvas, s, slide, { index });
  $('.current').classList.toggle('off', !slide.on);
  canvas.setAttribute('aria-label', `${nameOf(slide)}${slide.on ? '' : ', turned off'}. ${describe(nodes)}`);
  const on = activeSlides(s), i = on.indexOf(slide);
  for (const [sel, x] of [['.prev', i > 0 && on[i - 1]], ['.next', i >= 0 && on[i + 1]]]) {
    $(sel).hidden = !x;
    if (x) renderSlide($(`${sel} canvas`), s, x, { index: indexOf(x), px: 0.45 });
  }
  $('.spots').replaceChildren(...nodes.filter((n) => n.project || n.field).map((n) => spot(n, k)));
}

/** An invisible target over text or a picture. The panel offers the same by keyboard. */
function spot(n, k) {
  const r = n.rect, e = h('div.spot', {
    style: `left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px`,
    onclick: () => { if (n.field) openTab('slide', `text-${n.field}`); else { ui.openGame = n.project; ui.search = ''; openTab('games', `open-${n.project}`); } },
  });
  if (n.kind === 'cover') {
    e.addEventListener('dragover', (ev) => { ev.preventDefault(); e.classList.add('drop'); });
    e.addEventListener('dragleave', () => e.classList.remove('drop'));
    e.addEventListener('drop', (ev) => { ev.preventDefault(); e.classList.remove('drop'); if (ev.dataTransfer.files[0]) setArt(n.project, ev.dataTransfer.files[0]); });
  }
  return e;
}
function openTab(tab, focus) {
  ui.tab = tab;
  drawPanel();
  const t = focus && $(`.panel [data-k="${focus}"]`);
  t?.focus();
  t?.scrollIntoView({ block: 'center' });
}

/* The real page in a frame, redrawn when the recap has changed and kept where it was scrolled. */
let pageKey = '', drawing = false;
async function drawPage() {
  if (ui.view !== 'page' || drawing) return;
  const key = JSON.stringify(store.s);
  if (key === pageKey) return;
  drawing = true;
  pageKey = key;
  try {
    const frame = $('.page-view'), y = frame.contentWindow?.scrollY || 0;
    await previewPage(store.s);
    frame.onload = () => {
      const d = frame.contentDocument;
      d.documentElement.style.scrollBehavior = 'auto';
      frame.contentWindow.scrollTo(0, y);
      // Links would leave the editor, so they open beside it.
      for (const a of d.querySelectorAll('a[href]')) a.target = '_blank';
    };
    frame.contentWindow.location.replace(`/preview/${store.s.year}/`);
  } catch (e) { toast(`The page could not be drawn. ${e.message}`); }
  drawing = false;
  if (pageKey !== JSON.stringify(store.s)) drawPage();
}

let allFonts = null;
function drawPanel() {
  if (ui.tab === 'style' && !allFonts) allFonts = allFontsReady().then(() => { if (ui.tab === 'style') drawPanel(); });
  const panel = $('.panel'), active = document.activeElement;
  const keep = panel.contains(active) || $('.tabs').contains(active) ? active.dataset.k : null, scroll = panel.scrollTop, was = panel.dataset.tab;
  const choose = (key) => { ui.tab = key; drawPanel(); };
  $('.tabs').replaceChildren(...TABS.map(([key, icon, label]) => h('button.ib', {
    type: 'button', role: 'tab', id: `tab-${key}`, 'aria-selected': String(ui.tab === key), 'aria-controls': 'panel', 'aria-label': label, 'data-tip': label, 'data-k': `tab-${key}`, tabindex: ui.tab === key ? 0 : -1,
    onclick: () => choose(key),
    onkeydown: (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopPropagation();
      const next = TABS[(TABS.findIndex(([x]) => x === key) + d + TABS.length) % TABS.length][0];
      choose(next);
      $(`#tab-${next}`).focus();
    },
  }, svg(icon))));
  panel.id = 'panel';
  panel.replaceChildren(...buildPanel(current()));
  const view = `${ui.tab}${ui.tab === 'slide' ? current()?.id : ''}`;
  panel.dataset.tab = view;
  panel.scrollTop = was === view ? scroll : 0;
  if (ui.focus) {
    const t = panel.querySelector(`[data-k="${ui.focus}"]`);
    ui.focus = null;
    t?.focus();
    t?.select?.();
  } else if (keep) app.querySelector(`.side-col [data-k="${CSS.escape(keep)}"]`)?.focus({ preventScroll: true });
}

function drawFilm() {
  const film = $('.film'), s = store.s, cur = current(), keep = film.contains(document.activeElement) ? document.activeElement.dataset.k : null, scroll = film.scrollLeft;
  const row = h('div.slides', {}, s.slides.map((x, i) => {
    const c = document.createElement('canvas');
    renderSlide(c, s, x, { index: indexOf(x), px: 168 / SIZES[s.size].h });
    const label = `${i + 1}. ${nameOf(x)}${x.on ? '' : ' (off)'}`;
    return h(`button.thumb${x.on ? '' : '.off'}`, { type: 'button', 'aria-label': label, 'data-tip': label, 'aria-current': x === cur ? 'true' : null, 'data-k': `th-${x.id}`, onclick: () => { if (ui.tab !== 'style') ui.tab = 'slide'; pick(x.id); } }, c, !x.on && svg('eye-off', 20));
  }));
  sortable(row, { item: '.thumb', horizontal: true, onMove: moveSlide });
  film.replaceChildren(row, iconButton('plus', 'Add a slide after this one', () => openTab('add', `add-${Object.keys(TYPES)[1]}`), { k: 'add' }));
  film.scrollLeft = scroll;
  if (keep) film.querySelector(`[data-k="${CSS.escape(keep)}"]`)?.focus({ preventScroll: true });
}

/* ---- years and publishing ---- */

async function openYear(year) {
  if (store.s && unsaved()) await saveNow();
  useYear(year);
  Object.assign(ui, { slide: null, openGame: null, search: '', pick: '' });
  pageKey = '';
  reset(normalize(await api(String(year))));
  document.title = `${year} recap editor`;
  history.replaceState(null, '', `#${year}`);
  refresh({ panel: true });
}
async function startYear(year) {
  try {
    await api(`${year}/new`, nextYear(store.s, year));
    ui.years.unshift(year);
    await openYear(year);
    toast(`${year} starts with the look and slides of ${year - 1}. Words and games are yours to fill in.`);
  } catch (e) { toast(e.message); drawTop(); }
}
async function publishNow() {
  ui.busy = 'Starting…';
  drawTop();
  try {
    await saveNow();
    const r = await publish(store.s, (t) => { ui.busy = t; drawTop(); });
    if (!ui.published.includes(store.s.year)) ui.published.push(store.s.year);
    toast(`Published to docs/${store.s.year}: ${(r.bytes / 1e6).toFixed(0)} MB. Push it with Git to put it online.`);
  } catch (e) { toast(`Publishing failed, and the old page was kept. ${e.message}`); }
  ui.busy = '';
  drawTop();
}

/* ---- start up ---- */

setupTooltips();
onChange(refresh);
let imageTimer = 0;
onImage(() => {
  // Pictures arrive in bursts, so redraw once per burst.
  clearTimeout(imageTimer);
  imageTimer = setTimeout(() => refresh({ panel: !document.activeElement?.matches('.panel input, .panel textarea, .panel select') }), 90);
});
addEventListener('pagehide', saveOnExit);
addEventListener('beforeunload', (e) => { if (unsaved() || ui.busy) e.preventDefault(); });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  const typing = e.target.matches?.('input:not([type="range"]):not([type="checkbox"]), textarea, select');
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); undo(); return; }
  if (typing || e.target.matches?.('input') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});

const { years, published } = await api('years');
Object.assign(ui, { years, published });
buildShell();
const asked = +location.hash.slice(1);
await openYear(years.includes(asked) ? asked : years[0]);
