// The document: one year's recap. Plain JSON, stored in years/<year>/recap.json.

import { THEMES, STYLE_KEYS } from './themes.js';

/**
 * Every kind of slide: its text fields, and what else it holds.
 * `games` is a plain list of games, `items` a list where every game has its own label.
 */
export const TYPES = {
  cover: { name: 'Cover', fields: [['year', 'Big text'], ['title', 'Title'], ['line', 'Line on the page', 2]] },
  number: { name: 'Big number with games', games: true, link: true, fields: [['title', 'Title', 2], ['number', 'Number'], ['label', 'What it counts'], ['body', 'Text', 3]] },
  spotlight: { name: 'One game', items: 'one', hero: true, fields: [['title', 'Title', 2], ['number', 'Number'], ['label', 'What it counts'], ['body', 'Text', 3]] },
  games: { name: 'A few games', items: 'many', link: true, fields: [['title', 'Title', 2], ['body', 'Text', 3]] },
  winners: { name: 'Awards', items: 'many', emblem: true, link: true, fields: [['title', 'Title', 2], ['body', 'Text', 3]] },
  jam: { name: 'Game jam', items: 'many', link: true, fields: [['when', 'When and theme'], ['title', 'Title', 2], ['stats', 'Numbers, one per line, like 12 games', 3], ['body', 'Text', 3]] },
  growth: { name: 'Growth', link: true, mark: true, fields: [['title', 'Title', 2], ['from', 'From'], ['to', 'To'], ['label', 'What it counts'], ['per', 'Each shape is this many'], ['legend', 'Legend', 2], ['body', 'Text', 3]] },
  summary: { name: 'Summary card', fields: [['year', 'Big text'], ['title', 'Title', 2], ['rows', 'Rows, one per line, like 33 | games released', 7]] },
  closing: { name: 'Closing', qr: true, fields: [['title', 'Title', 2], ['body', 'Text', 3]] },
};

for (const t of Object.values(TYPES)) if (t.link) t.fields.push(['more', 'Link text on the page']);

export const slugify = (s) => String(s).normalize('NFKD').replace(/[’']/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 50);

/** An address-friendly name that nothing else in the list uses. */
export function freeId(wish, list, fallback) {
  const base = slugify(wish) || fallback, used = new Set(list.map((x) => x.id));
  let id = base, n = 2;
  while (used.has(id)) id = `${base}-${n++}`;
  return id;
}
export const blankSlide = (type, s) => ({ id: freeId(TYPES[type].name, s.slides, type), type, part: null, on: true, text: {}, games: [], items: [], bg: null });

/** Fill in whatever an older or hand-edited file leaves out. */
export function normalize(s) {
  const style = { locks: {}, yearArt: true, ...s.style };
  const theme = THEMES[style.theme] || THEMES.pakgamedev;
  for (const k of STYLE_KEYS) style[k] ??= structuredClone(theme[k]);
  return {
    v: 1, title: `PakGameDev ${s.year} recap`, description: '', notes: '', links: [], size: '1080x1350', ...s,
    parts: { org: 'What PakGameDev did', community: 'What Pakistani developers did', ...s.parts },
    games: s.games || [], slides: (s.slides || []).filter((x) => TYPES[x.type]).map((x) => ({ part: null, on: true, text: {}, games: [], items: [], bg: null, ...x })), style,
  };
}

/** A fresh year keeps the look and the order of slides. Words and games start empty. */
export function nextYear(s, year) {
  const n = structuredClone(s);
  Object.assign(n, { year, title: s.title.replaceAll(s.year, year), description: '', notes: '', games: [] });
  const jams = n.slides.filter((x) => x.type === 'jam');
  n.slides = n.slides.filter((x) => x.type !== 'jam' || x === jams[0]);
  for (const x of n.slides) {
    const keep = { cover: ['title'], closing: ['title', 'body'], summary: ['title'], growth: ['per', 'legend', 'label'] }[x.type] || [];
    x.text = Object.fromEntries(Object.entries(x.text).filter(([k]) => keep.includes(k)).map(([k, v]) => [k, v.replaceAll(String(s.year + 1), String(year + 1))]));
    if (x.type === 'cover' || x.type === 'summary') x.text.year = String(year);
    x.games = []; x.items = [];
    if (!['cover', 'closing', 'summary'].includes(x.type)) x.id = freeId(TYPES[x.type].name, n.slides.filter((y) => y !== x), x.type);
    delete x.hero; delete x.emblem;
    if (x.type !== 'closing') delete x.link;
  }
  return n;
}

export const gameOf = (s, id) => s.games.find((g) => g.id === id);
export const gamesOf = (s, slide) => slide.games.map((id) => gameOf(s, id)).filter(Boolean);
/** Items with their game attached. Items whose game was deleted are left out. */
export const itemsOf = (s, slide) => slide.items.map((i) => ({ ...i, game: gameOf(s, i.game) })).filter((i) => i.game);
export const wallGames = (s) => s.games.filter((g) => g.wall !== false && g.art);
export const activeSlides = (s) => s.slides.filter((x) => x.on);
export const textOf = (slide, key) => String(slide.text[key] ?? '');
export const linesOf = (slide, key) => textOf(slide, key).split('\n').map((x) => x.trim()).filter(Boolean);
export const nameOf = (slide) => textOf(slide, 'title').split('\n')[0] || TYPES[slide.type].name;

/** "1.28M | impressions" */
export const rowsOf = (slide) => linesOf(slide, 'rows').map((l) => { const [a, ...b] = l.split('|'); return [a.trim(), b.join('|').trim()]; });
/** "68 sign-ups" */
export const statsOf = (slide) => linesOf(slide, 'stats').map((l) => { const m = l.match(/^(\S+)\s+(.*)$/); return m ? [m[1], m[2]] : [l, '']; });
export const commas = (v) => (/^\d{4,}$/.test(v) ? Number(v).toLocaleString('en') : v);

/** A game controller on a 24 by 24 grid, with its buttons cut out. Fill it with the even-odd rule. */
export const PAD = 'M17.32 5H6.68a4 4 0 0 0-3.978 3.59C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.544-.604-6.584-.702-7.41A4 4 0 0 0 17.32 5zM7.3 8.2h1.4v1.6h1.6v1.4H8.7v1.6H7.3v-1.6H5.7V9.8h1.6zM13.8 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0zM16.4 9.4a1 1 0 1 0 2 0a1 1 0 1 0-2 0z';

/** Numbers behind the stars. Never more than 200 stars. */
export function growthOf(slide) {
  const num = (k) => Math.max(0, parseFloat(textOf(slide, k).replace(/,/g, '')) || 0);
  const from = num('from'), to = num('to');
  let per = num('per') || Math.max(1, Math.ceil(to / 50));
  while (to / per > 200) per *= 2;
  const legend = textOf(slide, 'legend').replaceAll('{from}', commas(String(from))).replaceAll('{new}', commas(String(to - from)));
  return { from, to, per, total: Math.round(to / per), old: Math.round(from / per), legend };
}
