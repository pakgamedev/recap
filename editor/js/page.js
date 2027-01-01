// Turns a recap into the public page. Everything is plain HTML, so the page reads
// fine without scripts. page/recap.js adds sharing and a little motion.

import { textOf, gamesOf, itemsOf, statsOf, growthOf, activeSlides, nameOf, commas, PAD } from './state.js';
import { FONTS, stack } from './themes.js';
import { pageUrl, ORG } from './config.js';
import { getImage } from './images.js';
import { isRtl } from './text.js';
import { contrast, inksFor } from './color.js';
import { icon } from './icons.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Text for the page. Urdu gets its own font and direction. */
const T = (s) => { const t = esc(s).replace(/\n/g, '<br>'); return isRtl(String(s ?? '')) ? `<span lang="ur" dir="rtl">${t}</span>` : t; };
const href = (u) => (/^https?:\/\//.test(u || '') ? esc(u) : '');
const el = (tag, cls, s) => (String(s ?? '').trim() ? `<${tag}${cls ? ` class="${cls}"` : ''}>${T(s)}</${tag}>` : '');

function picture(ref, alt, cls = '', eager = false) {
  if (!ref) return '';
  const im = getImage(ref), size = im.status === 'ok' ? ` width="${im.w}" height="${im.h}"` : '';
  // Art that is nearly square is shown whole, not cropped.
  const square = im.status === 'ok' && im.w / im.h < 1.5 ? ' whole' : '';
  return `<img class="${cls}${square}" src="art/${encodeURIComponent(ref)}" alt="${esc(alt)}"${size}${eager ? '' : ' loading="lazy"'} decoding="async">`;
}
const linked = (url, inner, cls, title) => (href(url) ? `<a class="${cls}" href="${href(url)}"${title ? ` title="${esc(title)}"` : ''}>${inner}</a>` : `<span class="${cls}">${inner}</span>`);

const shareOne = (slide) => `<button class="share-one" type="button" data-share="${slide.id}" aria-label="Share this: ${esc(nameOf(slide))}">${icon('share', 18)}<span>Share</span></button>`;
function actions(slide) {
  const more = href(slide.link) ? `<a class="more" href="${href(slide.link)}">${esc(textOf(slide, 'more') || 'See more')}${icon('arrow-right', 18)}</a>` : '';
  return `<p class="actions">${more}${shareOne(slide)}</p>`;
}
const words = (slide) => {
  const f = (k) => textOf(slide, k);
  return `<div class="words">
<p class="big"><strong>${T(f('number'))}</strong> <span>${T(f('label'))}</span></p>
${el('h3', '', f('title'))}
${el('p', 'body', f('body'))}
${actions(slide)}
</div>`;
};
const game = (i) => `<figure class="game">${linked(i.game.url, picture(i.game.art, i.game.title), 'art')}<figcaption>${el('b', 'label', i.label)}${el('strong', '', i.game.title)}<span>${T([i.game.studio, i.note].filter(Boolean).join('. '))}</span></figcaption></figure>`;
const wrap = (slide, cls, inner) => `<section class="s ${cls}" id="${slide.id}">${inner}</section>`;

const SECTIONS = {
  number: (s, slide, n) => wrap(slide, `number${n % 2 ? ' flip' : ''}`, `${words(slide)}
<ul class="mosaic">${gamesOf(s, slide).map((g) => `<li>${linked(g.url, `${picture(g.art, '')}<span>${T(g.title)}</span>`, 'tile')}</li>`).join('')}</ul>`),

  spotlight: (s, slide) => {
    const i = itemsOf(s, slide)[0];
    return wrap(slide, 'spotlight', `${picture(slide.hero || i?.game.art, i?.game.title || '', 'hero-art')}${words(slide)}`);
  },

  games: (s, slide) => wrap(slide, 'games', `<div class="head">${el('h3', '', textOf(slide, 'title'))}${el('p', 'body', textOf(slide, 'body'))}${actions(slide)}</div>
<div class="pair">${itemsOf(s, slide).map(game).join('')}</div>`),

  winners: (s, slide) => wrap(slide, 'winners', `<div class="head">${slide.emblem ? picture(slide.emblem, '', 'emblem') : ''}<div>${el('h3', '', textOf(slide, 'title'))}${el('p', 'body', textOf(slide, 'body'))}${actions(slide)}</div></div>
<div class="awards">${itemsOf(s, slide).map(game).join('')}</div>`),

  growth: (s, slide) => {
    const g = growthOf(slide), cols = g.total <= 24 ? Math.min(6, g.total || 1) : 10, c = 40, rows = Math.ceil(g.total / cols);
    const pts = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 7.6 : 18; return `${(20 + Math.cos(a) * r).toFixed(1)},${(21.5 + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
    const stars = Array.from({ length: g.total }, (_, i) => `<path ${slide.mark === 'pad' ? `d="${PAD}" fill-rule="evenodd"` : `d="M${pts}z"`} transform="translate(${(i % cols) * c} ${Math.floor(i / cols) * c})${slide.mark === 'pad' ? ' translate(-1.6 -1.6) scale(1.8)' : ''}"${i < g.old ? ' class="old"' : ` style="--i:${i - g.old}"`}/>`).join('');
    return wrap(slide, 'growth', `<div class="words"><p class="big"><strong>${esc(commas(textOf(slide, 'to')))}</strong> <span>${T(textOf(slide, 'label'))}</span></p>
${el('h3', '', textOf(slide, 'title'))}${el('p', 'body', textOf(slide, 'body'))}${actions(slide)}</div>
<figure class="stars"><svg viewBox="0 0 ${cols * c} ${rows * c}" role="img" aria-label="${esc(g.legend || `${textOf(slide, 'to')} ${textOf(slide, 'label')}`)}">${stars}</svg>${el('figcaption', '', g.legend)}</figure>`);
  },

  /** Jams that follow each other share one row. */
  jams: (s, slides) => `<div class="s jams">${slides.map((slide) => {
    const items = itemsOf(s, slide), stats = statsOf(slide);
    return `<section class="jam${items.length > 1 ? ' wide' : ''}" id="${slide.id}"><div class="jam-head">${el('p', 'when', textOf(slide, 'when'))}${el('h3', '', textOf(slide, 'title'))}${el('p', 'body', textOf(slide, 'body'))}${stats.length ? `<dl>${stats.map(([n, l]) => `<div><dt>${T(l)}</dt><dd>${T(n)}</dd></div>`).join('')}</dl>` : ''}</div><div class="podium">${items.map(game).join('')}</div>${actions(slide)}</section>`;
  }).join('')}</div>`,

  closing: (s, slide) => wrap(slide, 'closing', `${el('h2', '', textOf(slide, 'title'))}${el('p', 'body', textOf(slide, 'body'))}
<p class="links">${s.links.filter((l) => href(l.url)).map((l, i) => `<a class="button${i ? ' quiet' : ''}" href="${href(l.url)}">${esc(l.label)}</a>`).join('')}</p>`),
};

const shareBand = (s, slides) => `<section class="s band" id="share"><div class="head"><h2>Share the year</h2><p class="body">Every highlight comes as a picture, ready for stories and posts. Take one, a few, or all ${slides.length}.</p><p class="actions"><button class="button" type="button" data-share="*">${icon('share', 20)}<span>Choose slides to share</span></button></p></div>
<ul class="strip">${slides.map((x) => `<li><button type="button" data-share="${x.id}" aria-label="Share: ${esc(nameOf(x))}"><img src="slides/thumb/feed-${x.id}.jpg" alt="" width="360" height="450" loading="lazy" decoding="async"></button></li>`).join('')}</ul></section>`;

/** The body: hero, then parts with their sections, then sharing and the closing. */
function content(s) {
  const slides = activeSlides(s), out = [];
  let part = null, n = 0, jams = [];
  const flush = () => { if (jams.length) out.push(SECTIONS.jams(s, jams)); jams = []; };
  const cover = slides.find((x) => x.type === 'cover'), closing = slides.filter((x) => x.type === 'closing');
  for (const x of slides) {
    if (['cover', 'closing', 'summary'].includes(x.type)) continue;
    if (x.type !== 'jam' || x.part !== part) flush();
    if (x.part && x.part !== part) { part = x.part; out.push(`<h2 class="part" id="${x.part}"><span>${T(s.parts[x.part])}</span></h2>`); }
    if (x.type === 'jam') jams.push(x); else out.push(SECTIONS[x.type](s, x, n));
    if (x.type === 'number') n++;
  }
  flush();
  const year = (cover && textOf(cover, 'year')) || String(s.year), split = /^\d{4}$/.test(year) ? [year.slice(0, 2), year.slice(2)] : [year];
  return `<header class="hero">
<h1><span class="year">${split.map((y) => `<span>${esc(y)}</span>`).join('')}</span> <span class="title">${T(cover ? textOf(cover, 'title') : s.title)}</span></h1>
${el('p', 'line', cover && textOf(cover, 'line'))}
<p class="actions"><button class="button" type="button" data-share="*">${icon('share', 22)}<span>Share the recap</span></button></p>
</header>
${out.join('\n')}
${shareBand(s, slides)}
${closing.map((x) => SECTIONS.closing(s, x)).join('\n')}`;
}

/** Colours and type of the page, worked out from the same style as the slides. */
function look(s, art) {
  const f = FONTS[s.style.fonts], { pal } = art, p = s.style.palette;
  const inks = inksFor(p), onAccent = contrast(pal.accent, inks.dark) > contrast(pal.accent, inks.light) ? inks.dark : inks.light;
  const scan = s.style.bg === 'site' ? s.style.scan * 0.3 : 0;
  return `:root{--base:${art.base};--ink:${pal.ink};--muted:${pal.muted};--accent:${pal.accent};--accent-text:${pal.accentText};--on-accent:${onAccent};--c1:${p[1]};--c2:${p[2]};--c3:${p[3]};
--head:${stack(f.head).replace(/"/g, "'")};--body:${stack(f.body).replace(/"/g, "'")};--hw:${f.hw};--track:${f.track}em;--lead:${Math.max(f.lead, 0.98)};--hk:${f.k};--bk:${f.bk || 1};--caps:${f.caps ? 'uppercase' : 'none'};
--yw:${art.year.full.toFixed(3)};--yw2:${art.year.half.toFixed(3)};--cap:${art.year.cap.toFixed(3)};--scan:${scan.toFixed(2)}}
.bg{background-image:url(${art.bgWide})}@media(max-aspect-ratio:1/1){.bg{background-image:url(${art.bgTall})}}
${art.wall ? `.year{background-image:url(${art.wall})}` : '.year{background-image:linear-gradient(var(--accent),var(--accent))}'}
${art.band ? `.part::before{background-image:url(${art.band})}` : '.part::before{display:none}'}`;
}

const SOCIALS = [['x', 'X'], ['bluesky', 'Bluesky'], ['linkedin', 'LinkedIn'], ['reddit', 'Reddit'], ['whatsapp', 'WhatsApp']];
const dialog = (s, slides) => `<dialog id="sharing" aria-labelledby="sharing-title">
<form method="dialog" class="d-top"><h2 id="sharing-title">Share the recap</h2><button class="close" aria-label="Close">${icon('x', 22)}</button></form>
<div class="d-tools"><div class="sizes" role="radiogroup" aria-label="Shape">${[['feed', 'Posts', '4:5'], ['tall', 'Stories', '9:16']].map(([k, n, r], i) => `<label><input type="radio" name="size" value="${k}"${i ? '' : ' checked'}><span>${n} <small>${r}</small></span></label>`).join('')}</div><button type="button" class="all"></button></div>
<ul class="pick">${slides.map((x, i) => `<li><label><input type="checkbox" value="${x.id}"><img alt="${esc(`${i + 1}. ${nameOf(x)}`)}" data-id="${x.id}" decoding="async"><i>${icon('check', 18)}</i></label></li>`).join('')}</ul>
<div class="d-foot"><p class="status" role="status"></p><div class="d-do"><button type="button" class="button send" hidden>${icon('share', 20)}<span></span></button><button type="button" class="button save">${icon('download', 20)}<span></span></button><button type="button" class="button quiet pdf">${icon('linkedin', 20)}<span>PDF for LinkedIn</span></button><button type="button" class="button quiet copy" hidden>${icon('copy', 20)}<span>Copy image</span></button></div>
<div class="d-link"><span class="what"></span><div><button type="button" class="link-copy">${icon('link', 20)}<span>Copy link</span></button>${SOCIALS.map(([k, n]) => `<a data-to="${k}" target="_blank" rel="noopener" aria-label="Post the link on ${n}" title="${n}">${icon(k === 'x' ? 'x-social' : k, 20)}</a>`).join('')}</div></div></div>
</dialog>`;

/**
 * @param art { bgWide, bgTall, wall, band, base, pal, year }: picture addresses and measurements
 */
export function buildPage(s, art) {
  const url = pageUrl(s.year), slides = activeSlides(s), cover = slides[0], preview = `${url}slides/link/${cover.id}.jpg`;
  const data = { '@context': 'https://schema.org', '@type': 'WebPage', name: s.title, description: s.description, url, inLanguage: 'en', primaryImageOfPage: preview, isPartOf: { '@type': 'WebSite', name: ORG, url: 'https://pakgamedev.com/' }, publisher: { '@type': 'Organization', name: 'Pakistan Game Dev', alternateName: ORG, url: 'https://pakgamedev.com/' } };
  const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(s.title)}</title>
<meta name="description" content="${esc(s.description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="${art.base}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${ORG}">
<meta property="og:title" content="${esc(s.title)}">
<meta property="og:description" content="${esc(s.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${preview}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${preview}">
<link rel="icon" type="image/png" href="logo.png">
<link rel="stylesheet" href="css/fonts.css">
<link rel="stylesheet" href="page.css">
<style>${look(s, art)}</style>
<script type="application/ld+json">${json(data)}</script>
<script>document.documentElement.classList.add('js')</script>
</head>
<body data-year="${s.year}" data-title="${esc(s.title)}">
<div class="bg" aria-hidden="true"></div>
<nav class="top" aria-label="${ORG}"><a class="home" href="https://pakgamedev.com/"><img src="logo.png" alt="" width="36" height="36"><span>${ORG}</span></a><button class="button small" type="button" data-share="*">${icon('share', 18)}<span>Share</span></button></nav>
<main>
${content(s)}
</main>
<footer>${el('p', '', s.notes)}<p class="years" hidden>Other years: </p><p><a href="https://pakgamedev.com/">pakgamedev.com</a></p></footer>
${dialog(s, slides)}
<script type="module" src="recap.js"></script>
</body>
</html>
`;
}

/** A small page per slide, so a pasted link shows that slide. People who open it land on the recap. */
export function buildSlidePage(s, slide) {
  const url = `${pageUrl(s.year)}s/${slide.id}/`, title = nameOf(slide), to = ['cover', 'summary'].includes(slide.type) ? '../../' : `../../#${slide.id}`;
  const img = `${pageUrl(s.year)}slides/link/${slide.id}.jpg`, about = textOf(slide, 'body') || s.description;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | ${esc(s.title)}</title>
<meta name="description" content="${esc(about)}">
<meta name="robots" content="noindex">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${ORG}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${img}">
<script>location.replace(${JSON.stringify(to)})</script>
</head>
<body><p><a href="${to}">Open the ${esc(s.title)}</a></p></body>
</html>
`;
}
