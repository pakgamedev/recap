// Sharing, and tiles that appear as they scroll into view. The page works without this file.

import { makeZip } from './zip.js?v=3679cd2fe2';
import { makePdf } from './pdf.js?v=3679cd2fe2';

const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const year = document.body.dataset.year, title = document.body.dataset.title;
const home = $('link[rel="canonical"]').href;

/* ---- motion ---- */

$$('.mosaic').forEach((m) => [...m.children].forEach((li, i) => li.style.setProperty('--i', i % 24)));
const seen = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -12% 0px' });
$$('.number, .growth').forEach((e) => seen.observe(e));

/* ---- other years ---- */

fetch('../years.json').then((r) => r.json()).then((years) => {
  const others = years.filter((y) => String(y) !== year), p = $('.years');
  if (!others.length) return;
  p.append(...others.flatMap((y, i) => { const a = document.createElement('a'); a.href = `../${y}/`; a.textContent = y; return i ? [', ', a] : [a]; }));
  p.hidden = false;
}).catch(() => {});

/* ---- sharing ---- */

const box = $('#sharing'), checks = $$('.pick input', box), all = checks.map((c) => c.value);
const save = $('.save', box), send = $('.send', box), copy = $('.copy', box), pdf = $('.pdf', box), status = $('.status', box);
const MAX_SEND = 10; // Browsers refuse to hand more files than this to another app.
let size = 'feed', busy = false;

const picked = () => checks.filter((c) => c.checked).map((c) => c.value);
const say = (t = '') => { status.textContent = t; };
const label = (b, t) => { $('span', b).textContent = t; };
const pictures = (n) => `${n} ${n === 1 ? 'image' : 'images'}`;
const name = (id) => `pakgamedev-${year}-${String(all.indexOf(id) + 1).padStart(2, '0')}-${id}${size === 'tall' ? '-story' : ''}.jpg`;

const loaded = new Map();
/** Each picture is fetched once. A failed one may be tried again. */
function picture(id) {
  const url = `slides/${size}/${id}.jpg`;
  if (!loaded.has(url)) {
    loaded.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error('The image could not be loaded.'); return r.blob(); }).catch((e) => { loaded.delete(url); throw e; }));
  }
  return loaded.get(url);
}
const bytes = async (id) => new Uint8Array(await (await picture(id)).arrayBuffer());
const bundle = () => `pakgamedev-${year}-recap${size === 'tall' ? '-stories' : ''}`;
const files = (ids) => Promise.all(ids.map(async (id) => new File([await picture(id)], name(id), { type: 'image/jpeg' })));

const touch = matchMedia('(pointer: coarse)').matches;
const canSend = touch && !!navigator.canShare?.({ files: [new File(['x'], 'x.jpg', { type: 'image/jpeg' })] });
const canCopy = 'ClipboardItem' in window && !!navigator.clipboard?.write;

/** One slide has its own link, whose preview shows that slide. Otherwise it is the whole page. */
function target() {
  const ids = picked(), one = ids.length === 1 ? ids[0] : null;
  const url = one ? `${home}s/${one}/` : home;
  const text = one ? `${$(`.pick img[data-id="${one}"]`).alt.replace(/^\d+\. /, '')} (${title})` : title;
  return { one, url, text };
}
const LINKS = {
  x: (u, t) => `https://x.com/intent/post?text=${t}&url=${u}`,
  bluesky: (u, t) => `https://bsky.app/intent/compose?text=${t}%20${u}`,
  linkedin: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
  reddit: (u, t) => `https://www.reddit.com/submit?url=${u}&title=${t}`,
  whatsapp: (u, t) => `https://wa.me/?text=${t}%20${u}`,
};

function draw() {
  const ids = picked(), n = ids.length, { one, url, text } = target();
  box.classList.toggle('tall', size === 'tall');
  $('.all', box).textContent = n === all.length ? 'Clear all' : 'Select all';
  send.hidden = !canSend;
  const count = n > 1 ? (n === all.length ? ' all' : ` ${n}`) : '';
  label(send, `Share${count}`);
  send.disabled = busy || !n || n > MAX_SEND;
  save.classList.toggle('quiet', canSend);
  label(save, `Download${count}`);
  save.disabled = busy || !n;
  pdf.hidden = n === 1; // A carousel needs more than one slide.
  pdf.disabled = busy || !n;
  copy.hidden = !(canCopy && n === 1);
  copy.disabled = busy;
  $('.what', box).textContent = one ? 'Or post a link to this slide:' : 'Or post a link to the recap:';
  for (const a of $$('[data-to]', box)) a.href = LINKS[a.dataset.to](encodeURIComponent(url), encodeURIComponent(text));
  if (canSend && n > MAX_SEND) say(`Phones can share up to ${MAX_SEND} images at a time. Choose ${MAX_SEND} or fewer, or download them all.`);
  // Fetch early: phones only allow sharing right after a tap, which a slow download would outlast.
  if (canSend && n && n <= MAX_SEND) files(ids).catch(() => {});
}
function showThumbs() { for (const i of $$('.pick img', box)) i.src = `slides/thumb/${size}-${i.dataset.id}.jpg`; }

function open(which) {
  for (const c of checks) c.checked = which === '*' || c.value === which;
  say();
  showThumbs();
  draw();
  box.showModal();
  const at = checks.find((c) => c.checked);
  if (which !== '*') at?.closest('li').scrollIntoView({ block: 'center' }); else $('.pick', box).scrollTop = 0;
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-share]'); if (b) open(b.dataset.share); });
box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
$('.pick', box).addEventListener('change', () => { say(); draw(); });
$('.sizes', box).addEventListener('change', (e) => { size = e.target.value; say(); showThumbs(); draw(); });
$('.all', box).addEventListener('click', () => { const on = picked().length !== all.length; for (const c of checks) c.checked = on; say(); draw(); });

async function work(message, fn) {
  if (busy) return;
  busy = true;
  say(message);
  draw();
  try { say(await fn()); } catch (e) { say(e.name === 'AbortError' ? '' : `That did not work. ${e.message}`); }
  const said = status.textContent;
  busy = false;
  draw();
  if (said) say(said);
}
function download(blob, as) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: as });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
save.addEventListener('click', () => work('Getting the images…', async () => {
  const ids = picked();
  if (ids.length === 1) { download(await picture(ids[0]), name(ids[0])); return 'Image downloaded.'; }
  const list = await Promise.all(ids.map(async (id) => ({ name: name(id), bytes: await bytes(id) })));
  download(makeZip(list), `${bundle()}.zip`);
  return `${pictures(ids.length)} downloaded in one ZIP file.`;
}));
pdf.addEventListener('click', () => work('Making the PDF…', async () => {
  download(makePdf(await Promise.all(picked().map(bytes)), title), `${bundle()}.pdf`);
  return 'PDF downloaded. Add it to a LinkedIn post as a document and it becomes a carousel.';
}));
send.addEventListener('click', () => work('Getting the images…', async () => {
  const list = await files(picked());
  try { await navigator.share({ files: list }); return ''; } catch (e) {
    if (e.name === 'NotAllowedError') return 'The images are ready. Tap Share again.';
    throw e;
  }
}));
copy.addEventListener('click', () => work('Copying…', async () => {
  // The clipboard only takes PNG. Safari needs the promise itself, not its result.
  const png = picture(picked()[0]).then((b) => createImageBitmap(b)).then((bmp) => {
    const c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    c.getContext('2d').drawImage(bmp, 0, 0);
    return new Promise((r) => c.toBlob(r, 'image/png'));
  });
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  return 'Image copied. Paste it into your post.';
}));
$('.link-copy', box).addEventListener('click', async () => {
  const { url } = target();
  try { await navigator.clipboard.writeText(url); say('Link copied.'); } catch { say(`Copy this link: ${url}`); }
});
