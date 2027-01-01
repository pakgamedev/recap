// The side panel: one slide, the games, the recap as a whole, and the style.

import { h, svg, iconButton, field, sortable, pickImage, toast } from './ui.js';
import { store, ui, commit, notify, api } from './store.js';
import { TYPES, gameOf, gamesOf, wallGames, blankSlide, freeId, nameOf } from './state.js';
import { FONTS, BACKGROUNDS, CONTROLS, THEMES, stack, applyTheme, shuffleStyle } from './themes.js';
import { SIZES, pageUrl } from './config.js';
import { getImage, artUrl } from './images.js';
import { paintBackground } from './backgrounds.js';
import { paintProjectCover } from './scene.js';
import { renderSlide } from './render.js';
import { extractPalette } from './color.js';

const text = (value, oninput, { multi, k, ...rest } = {}) => {
  const e = h(multi ? 'textarea' : 'input', { value, 'data-k': k, dir: 'auto', rows: multi || null, type: multi ? null : 'text', ...rest });
  e.addEventListener('input', () => oninput(e.value));
  return e;
};
const head = (title, ...actions) => h('div.panel-head', {}, h('h2', {}, title), h('div.row', {}, actions));
const select = (options, value, onchange, rest = {}) => h('select', { onchange: (e) => onchange(e.target.value), ...rest }, options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
const byTitle = (s) => [...s.games].sort((a, b) => a.title.localeCompare(b.title));

function thumb(game, w = 64, hh = 36) {
  const c = h('canvas', { width: w * 2, height: hh * 2, style: `width:${w}px;height:${hh}px`, 'aria-hidden': 'true' });
  paintProjectCover(c.getContext('2d'), store.s, game, 0, 0, w * 2, hh * 2);
  return c;
}
/** Ask for a picture, store it with this year, and hand back its file name. */
async function uploadArt(file) {
  const f = file || await pickImage();
  if (!f) return null;
  try { return (await api(`${store.s.year}/art?name=${encodeURIComponent(f.name)}`, f)).art; } catch (e) { toast(e.message); return null; }
}
export async function setArt(gameId, file) {
  const art = await uploadArt(file);
  if (art) commit((d) => { gameOf(d, gameId).art = art; });
}

/* ---- slide ---- */

export function moveSlide(from, to) {
  if (to < 0 || to >= store.s.slides.length) return;
  commit((s) => s.slides.splice(to, 0, s.slides.splice(from, 1)[0]));
}
function addSlide(type) {
  const slide = blankSlide(type, store.s), at = store.s.slides.findIndex((x) => x.id === ui.slide);
  slide.text.title = TYPES[type].name;
  slide.part = store.s.slides[at]?.part || null;
  ui.slide = slide.id;
  ui.tab = 'slide';
  commit((d) => { d.slides.splice(at < 0 ? d.slides.length : at + 1, 0, slide); });
}
const addPanel = () => [head('Add a slide', iconButton('x', 'Close', () => { ui.tab = 'slide'; notify(); })),
  h('div.types', {}, Object.entries(TYPES).map(([type, t]) => h('button', { type: 'button', 'data-k': `add-${type}`, onclick: () => addSlide(type) }, t.name)))];

function itemsEditor(s, slide, i) {
  const one = TYPES[slide.type].items === 'one', edit = (fn, o) => commit((d) => fn(d.slides[i].items), o);
  const options = byTitle(s).map((g) => [g.id, g.title]), list = one ? slide.items.slice(0, 1) : slide.items;
  const move = (a, b) => { if (b >= 0 && b < slide.items.length) edit((x) => x.splice(b, 0, x.splice(a, 1)[0])); };
  const add = () => { if (!options.length) { toast('Add a game in the Games tab first.'); return; } edit((x) => x.push({ game: options[0][0], label: '', note: '' })); };
  const box = h('div', {}, list.map((item, k) => h('div.item', {},
    one ? h('span') : h('button.ib.small.grip', { type: 'button', 'aria-label': 'Reorder. Use the arrow keys.', 'data-tip': 'Drag, or use the arrow keys', 'data-k': `ig-${k}`, onkeydown: (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(k, k + d); } } }, svg('grip-vertical', 16)),
    h('div', {},
      h('div.row', {}, select(options, item.game, (v) => edit((x) => { x[k].game = v; }), { 'aria-label': 'Game', 'data-k': `item-${k}` }), !one && iconButton('x', 'Remove', () => edit((x) => x.splice(k, 1)), { cls: 'small' })),
      !one && text(item.label || '', (v) => edit((x) => { x[k].label = v; }, { panel: false, key: `l${slide.id}${k}` }), { 'aria-label': 'Label', placeholder: slide.type === 'winners' ? 'Award' : slide.type === 'jam' ? 'Place, like Winner' : 'What happened', k: `il-${k}` }),
      slide.type === 'games' && text(item.note || '', (v) => edit((x) => { x[k].note = v; }, { panel: false, key: `n${slide.id}${k}` }), { 'aria-label': 'Extra note', placeholder: 'Extra note after the studio', k: `in-${k}` })))));
  if (!one) sortable(box, { item: '.item', handle: '.grip', onMove: move });
  return h('div.group', {}, h('h3', {}, one ? 'Game' : 'Games'), box, (!one || !slide.items.length) && h('button.text', { type: 'button', 'data-k': 'item-add', onclick: add }, svg('plus', 16), 'Add a game'));
}

/** For slides with a plain list: tick the games that belong. */
function gamesPicker(s, slide, i) {
  const picked = new Set(slide.games), q = ui.pick.trim().toLowerCase();
  const rows = h('div.choices', {});
  const fill = () => rows.replaceChildren(...byTitle(s).filter((g) => !ui.pick.trim() || g.title.toLowerCase().includes(ui.pick.trim().toLowerCase()))
    .sort((a, b) => picked.has(b.id) - picked.has(a.id))
    .map((g) => h('label.check', {}, h('input', { type: 'checkbox', checked: picked.has(g.id), onchange: (e) => { const on = e.target.checked; if (on) picked.add(g.id); else picked.delete(g.id); commit((d) => { const l = d.slides[i].games; if (on) l.push(g.id); else l.splice(l.indexOf(g.id), 1); }, { panel: false }); count.textContent = `${picked.size} games on this slide`; } }), h('span', { dir: 'auto' }, g.title))));
  const count = h('h3', {}, `${gamesOf(s, slide).length} games on this slide`);
  fill();
  return h('div.group', {}, count, text(q ? ui.pick : '', (v) => { ui.pick = v; fill(); }, { placeholder: 'Search games', 'aria-label': 'Search games', k: 'pick' }), rows);
}

function artField(label, ref, set) {
  return h('div.group', {}, h('h3', {}, label), h('div.art-row', {}, ref && h('img', { src: artUrl(ref), alt: '' }),
    h('div.row', {}, iconButton('upload', ref ? 'Replace the picture' : 'Upload a picture', async () => { const a = await uploadArt(); if (a) set(a); }), ref && iconButton('trash-2', 'Remove the picture', () => set(undefined)))));
}

function slidePanel(s, slide) {
  if (!slide) return [head('Slide')];
  const i = s.slides.indexOf(slide), t = TYPES[slide.type], set = (key, v, o) => commit((d) => { d.slides[i][key] = v; }, o);
  const words = t.fields.map(([key, label, multi]) => field(label, text(slide.text[key] ?? '', (v) => commit((d) => { d.slides[i].text[key] = v; }, { panel: false, key: `t${slide.id}${key}` }), { multi, k: `text-${key}` })));
  return [
    head(t.name,
      iconButton('arrow-left', 'Move slide earlier', () => moveSlide(i, i - 1), { disabled: i === 0, k: 'sl-left' }),
      iconButton('arrow-right', 'Move slide later', () => moveSlide(i, i + 1), { disabled: i === s.slides.length - 1, k: 'sl-right' }),
      iconButton(slide.on ? 'eye' : 'eye-off', slide.on ? 'Turn slide off' : 'Turn slide on', () => set('on', !slide.on), { k: 'sl-eye' }),
      iconButton('trash-2', 'Delete slide', () => { ui.slide = (s.slides[i + 1] || s.slides[i - 1])?.id; commit((d) => d.slides.splice(i, 1)); }, { disabled: s.slides.length < 2, k: 'sl-del' })),
    !slide.on && h('p.note', {}, 'This slide is off. It is left out of the page and the shared pictures.'),
    h('div.group', {}, words),
    t.items && itemsEditor(s, slide, i),
    t.games && gamesPicker(s, slide, i),
    t.hero && artField('Wide picture on the page', slide.hero, (v) => set('hero', v)),
    t.emblem && artField('Emblem', slide.emblem, (v) => set('emblem', v)),
    h('div.group', {},
      t.mark && field('Shape', select([['star', 'Stars'], ['pad', 'Controllers']], slide.mark || 'star', (v) => set('mark', v), { 'data-k': 'sl-mark' })),
      (t.link || t.qr) && field(t.qr ? 'Link for the QR code' : 'Link on the page', text(slide.link || '', (v) => set('link', v, { panel: false, key: `lk${slide.id}` }), { spellcheck: 'false', inputmode: 'url', k: 'sl-link' })),
      !['cover', 'summary', 'closing'].includes(slide.type) && field('Part of the page', select([['', 'None'], ...Object.entries(s.parts)], slide.part || '', (v) => set('part', v || null), { 'data-k': 'sl-part' })),
      field('Name in the address', h('input', { type: 'text', value: slide.id, spellcheck: 'false', 'data-k': 'sl-id', onchange: (e) => {
        const id = freeId(e.target.value, s.slides.filter((x) => x !== slide), slide.type);
        ui.slide = id;
        set('id', id);
      } })),
      h('p.note', {}, `Shared as ${pageUrl(s.year).replace('https://', '')}s/${slide.id}/. Changing it breaks links people already shared.`)),
    h('div.group', {}, h('h3', {}, 'Background of this slide'), h('div.swatches', { role: 'group', 'aria-label': 'Background of this slide' },
      h('button.swatch.auto', { type: 'button', 'aria-pressed': String(!slide.bg), 'aria-label': 'Same as the other slides', 'data-tip': 'Same as the other slides', 'data-k': 'sbg-', onclick: () => set('bg', null) }, svg('link')),
      Object.entries(BACKGROUNDS).map(([key, b]) => bgSwatch(s, key, b.name, slide.bg === key, () => set('bg', key), 'sbg-')))),
  ];
}

/* ---- games ---- */

const editGame = (id, fn, o) => commit((s) => fn(gameOf(s, id)), { panel: false, ...o });
const usesOf = (s, id) => s.slides.filter((x) => x.games.includes(id) || x.items.some((y) => y.game === id));

async function addFromLink() {
  const { link } = ui;
  if (link.busy || !link.text.trim()) return;
  Object.assign(link, { busy: true, error: '' });
  notify();
  try {
    const g = await api(`${store.s.year}/lookup`, { url: link.text });
    const have = store.s.games.find((x) => x.url === g.url);
    if (have) { toast(`${have.title} is already here.`); ui.openGame = have.id; } else {
      const id = freeId(g.title, store.s.games, 'game');
      ui.openGame = id;
      commit((s) => s.games.unshift({ id, ...g, wall: true }));
    }
    link.text = '';
  } catch (e) { link.error = e.message; }
  link.busy = false;
  ui.focus = 'g-link';
  notify();
}

function gameForm(s, g) {
  const t = (key, label) => field(label, text(g[key] || '', (v) => editGame(g.id, (x) => { x[key] = v; }, { key: g.id + key }), { k: `g-${g.id}-${key}` })), used = usesOf(s, g.id);
  return h('div.group.form', {},
    h('div.row.cover-row', {}, thumb(g, 128, 60), iconButton('upload', g.art ? 'Replace the picture' : 'Upload a picture', () => setArt(g.id))),
    t('title', 'Title'), t('studio', 'Made by'), t('url', 'Link'),
    h('label.check', {}, h('input', { type: 'checkbox', checked: g.wall !== false, onchange: (e) => editGame(g.id, (x) => { x.wall = e.target.checked; }) }), 'Show in the year and the cover wall'),
    h('p.note', {}, used.length ? `On ${used.map(nameOf).join(', ')}.` : 'Not on any slide.'),
    h('button.text.danger', { type: 'button', onclick: () => commit((d) => { d.games = d.games.filter((x) => x.id !== g.id); for (const x of d.slides) { x.games = x.games.filter((y) => y !== g.id); x.items = x.items.filter((y) => y.game !== g.id); } }) }, svg('trash-2', 16), 'Delete this game'));
}

function gamesPanel(s) {
  const { link } = ui, ul = h('ul.games-list', {});
  const fill = () => {
    const q = ui.search.trim().toLowerCase();
    ul.replaceChildren(...s.games.filter((g) => !q || `${g.title} ${g.studio}`.toLowerCase().includes(q)).map((g) => {
      const open = ui.openGame === g.id;
      return h(`li.game${open ? '.open' : ''}`, {}, h('div.game-row', {},
        h('button.game-main', { type: 'button', 'aria-expanded': String(open), 'data-k': `open-${g.id}`, onclick: () => { ui.openGame = open ? null : g.id; notify(); } }, thumb(g), h('span.game-title', { dir: 'auto' }, g.title || 'Untitled')),
        h('span.count', {}, usesOf(s, g.id).length || '')), open && gameForm(s, g));
    }));
  };
  fill();
  return [
    head('Games', iconButton('plus', 'Add a game by hand', () => { const id = freeId('new-game', s.games, 'game'); ui.openGame = id; ui.focus = `g-${id}-title`; commit((d) => d.games.unshift({ id, title: 'New game', studio: '', url: '', art: null, wall: true })); }, { k: 'g-add' })),
    h('form.link-form', { onsubmit: (e) => { e.preventDefault(); addFromLink(); } },
      h('div.row', {}, h('input', { type: 'text', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'Steam or itch.io link', 'aria-label': 'Add a game by its Steam or itch.io link', value: link.text, disabled: link.busy, 'data-k': 'g-link', oninput: (e) => { link.text = e.target.value; } }),
        h('button.add', { type: 'submit', disabled: link.busy }, link.busy ? 'Fetching…' : 'Add')),
      h('p.note', { role: 'status' }, link.error || 'Fetches the title, studio and art.')),
    text(ui.search, (v) => { ui.search = v; fill(); }, { placeholder: `Search ${s.games.length} games`, 'aria-label': 'Search games', k: 'g-search' }),
    h('p.note'), ul,
  ];
}

/* ---- the recap as a whole ---- */

function recapPanel(s) {
  const t = (key, label, multi) => field(label, text(s[key], (v) => commit((d) => { d[key] = v; }, { panel: false, key }), { multi, k: `r-${key}` }));
  return [
    head('Recap'),
    h('div.group', {}, t('title', 'Title in search results and the browser tab'), t('description', 'Description for search results and link previews', 4)),
    h('div.group', {}, h('h3', {}, 'Parts of the page'), Object.entries(s.parts).map(([key, v]) => text(v, (x) => commit((d) => { d.parts[key] = x; }, { panel: false, key: `p${key}` }), { 'aria-label': `Heading of part ${key}`, k: `part-${key}` }))),
    h('div.group', {}, h('h3', {}, 'Links at the end'),
      s.links.map((l, i) => h('div.item', {}, h('span'), h('div', {},
        h('div.row', {}, text(l.label, (v) => commit((d) => { d.links[i].label = v; }, { panel: false, key: `ll${i}` }), { 'aria-label': 'Button text', k: `ll-${i}` }), iconButton('x', 'Remove link', () => commit((d) => d.links.splice(i, 1)), { cls: 'small' })),
        text(l.url, (v) => commit((d) => { d.links[i].url = v; }, { panel: false, key: `lu${i}` }), { 'aria-label': 'Address', spellcheck: 'false', k: `lu-${i}` })))),
      h('button.text', { type: 'button', onclick: () => commit((d) => d.links.push({ label: 'New link', url: 'https://' })) }, svg('plus', 16), 'Add a link')),
    h('div.group', {}, t('notes', 'Small print at the bottom of the page', 5)),
  ];
}

/* ---- style ---- */

const setStyle = (fn, o) => commit((s) => { fn(s.style); s.style.theme = null; }, o);

function lock(s, key, name) {
  const on = !!s.style.locks[key];
  return iconButton(on ? 'lock' : 'lock-open', on ? `${name} is locked. Shuffle and themes leave it alone.` : `Lock ${name.toLowerCase()} against shuffle and themes`,
    () => commit((d) => { d.style.locks[key] = !on; }), { pressed: on, cls: 'small', k: `lock-${key}` });
}

function bgSwatch(s, key, name, pressed, onclick, k) {
  const c = h('canvas', { width: 120, height: 88, 'aria-hidden': 'true' }), x = c.getContext('2d');
  x.scale(0.2, 0.2);
  const covers = wallGames(s).slice(0, 12).map((g) => (cx, a, b, w, hh) => paintProjectCover(cx, s, g, a, b, w, hh)), empty = key === 'wall' && !covers.length;
  paintBackground(x, 600, 440, { ...s.style, bg: key, scale: key === 'wall' ? 0.6 : 0.8, blur: 0, grain: 0, scan: 0 }, { px: 0.2, covers });
  return h('button.swatch', { type: 'button', disabled: empty, 'aria-pressed': String(pressed), 'aria-label': name, 'data-tip': empty ? `${name} needs at least one game` : name, 'data-k': k + key, onclick }, c);
}

function stylePanel(s) {
  const { style } = s, cover = s.slides.find((x) => x.type === 'cover') || s.slides[0];
  const px = 128 / Math.max(SIZES[s.size].w, SIZES[s.size].h);
  const themes = h('div.themes', { role: 'group', 'aria-label': 'Themes' }, Object.entries(THEMES).map(([key, t]) => {
    const c = h('canvas', { 'aria-hidden': 'true' });
    renderSlide(c, { ...s, style: { ...t, locks: {}, yearArt: style.yearArt } }, { ...cover, bg: null }, { px });
    return h('button.theme', { type: 'button', 'aria-pressed': String(style.theme === key), 'aria-label': t.name, 'data-tip': t.name, 'data-k': `theme-${key}`, onclick: () => commit((d) => applyTheme(d.style, key)) }, c);
  }));
  const names = ['Base', 'Main colour', 'Second colour', 'Third colour'];
  const palette = h('div.palette', {}, style.palette.map((c, i) => h('label.colour', { 'data-tip': names[i] },
    h('input', { type: 'color', value: c, 'aria-label': names[i], 'data-k': `col-${i}`, oninput: (e) => setStyle((x) => { x.palette[i] = e.target.value; }, { panel: false, key: `c${i}` }), onchange: () => notify() }))),
  iconButton('pipette', 'Take colours from the game art', () => {
    const p = extractPalette(wallGames(s).map((g) => getImage(g.art)).filter((x) => x.status === 'ok').map((x) => x.img));
    if (p) setStyle((x) => { x.palette = p; }); else toast('No pictures have loaded yet.');
  }, { k: 'extract' }));
  const fonts = h('div.fonts', { role: 'group', 'aria-label': 'Fonts' }, Object.entries(FONTS).map(([key, f]) => h('button.font', {
    type: 'button', 'aria-pressed': String(style.fonts === key), 'aria-label': `${f.head} with ${f.body}`, 'data-tip': `${f.head} with ${f.body}`, 'data-k': `font-${key}`,
    style: `font-family:${stack(f.head).replace(/"/g, "'")};font-weight:${f.hw};font-size:${Math.round(25 * f.k)}px`,
    onclick: () => setStyle((x) => { x.fonts = key; }),
  }, `Aa${String(s.year).slice(2)}`)));
  const inUse = new Set([style.bg, ...s.slides.map((x) => x.bg).filter(Boolean)].flatMap((b) => BACKGROUNDS[b].uses));
  const sliders = Object.entries(CONTROLS).filter(([k]) => inUse.has(k)).map(([key, c]) => {
    if (key === 'seed') {
      const input = h('input.num', { type: 'number', min: 0, max: 9999, value: style.seed, id: 'seed', 'data-k': 'seed', oninput: (e) => setStyle((x) => { x.seed = Math.abs(Math.trunc(+e.target.value)) % 100000 || 0; }, { panel: false, key }) });
      return h('div.slider', {}, h('label', { for: 'seed', 'data-tip': c.tip }, c.name), h('div.row', {}, input, iconButton('dices', 'Another arrangement', () => setStyle((x) => { x.seed = Math.floor(Math.random() * 1000); }), { cls: 'small', k: 'dice' })), lock(s, key, c.name));
    }
    const show = (v) => (c.unit ? `${v}${c.unit}` : `${Math.round(v * 100)}%`);
    const input = h('input', {
      type: 'range', min: c.min, max: c.max, step: c.step, value: style[key], id: `c-${key}`, 'data-k': `c-${key}`, 'aria-valuetext': show(style[key]), 'data-tip': show(style[key]),
      oninput: (e) => { const v = +e.target.value; e.target.setAttribute('aria-valuetext', show(v)); e.target.setAttribute('data-tip', show(v)); setStyle((x) => { x[key] = v; }, { panel: false, key }); },
    });
    return h('div.slider', {}, h('label', { for: `c-${key}` }, c.name), input, lock(s, key, c.name));
  });
  return [
    head('Style', h('button.text', { type: 'button', 'data-k': 'shuffle', 'data-tip': 'New colours, fonts and background. Locked settings stay.', onclick: () => commit((d) => shuffleStyle(d.style, wallGames(d).length > 0)) }, svg('shuffle', 18), 'Shuffle')),
    h('div.group', {}, themes),
    h('div.group', {}, h('div.label', {}, h('h3', {}, 'Colours'), lock(s, 'palette', 'Colours')), palette),
    h('div.group', {}, h('div.label', {}, h('h3', {}, 'Fonts'), lock(s, 'fonts', 'Fonts')), fonts),
    h('div.group', {}, h('label.check', {}, h('input', { type: 'checkbox', checked: style.yearArt, 'data-k': 'year-art', onchange: (e) => commit((d) => { d.style.yearArt = e.target.checked; }) }), 'Show the games inside the big year')),
    h('div.group', {}, h('div.label', {}, h('h3', {}, 'Background'), lock(s, 'bg', 'Background')),
      h('div.swatches', { role: 'group', 'aria-label': 'Background' }, Object.entries(BACKGROUNDS).map(([key, b]) => bgSwatch(s, key, b.name, style.bg === key, () => setStyle((x) => { x.bg = key; }), 'bg-'))),
      sliders),
  ];
}

export function buildPanel(slide) {
  const s = store.s;
  return { slide: () => slidePanel(s, slide), add: addPanel, games: () => gamesPanel(s), recap: () => recapPanel(s), style: () => stylePanel(s) }[ui.tab]().filter(Boolean);
}
