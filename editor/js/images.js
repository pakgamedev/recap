// Loads each picture once and shares it between preview, thumbnails and publishing.
// A picture is named by its file name in years/<year>/art/.

const cache = new Map(), listeners = new Set();
export const onImage = (fn) => listeners.add(fn);

let year = 0;
/** Pictures belong to a year, so switching years starts afresh. */
export function useYear(y) { if (y !== year) { year = y; cache.clear(); } }
export const artUrl = (ref) => `/art/${year}/${encodeURIComponent(ref)}`;

export function getImage(ref) {
  if (!ref) return { status: 'none' };
  let e = cache.get(ref);
  if (!e) {
    e = { status: 'loading' };
    const img = new Image();
    e.done = new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; }).then(
      () => { Object.assign(e, { status: 'ok', img, w: img.naturalWidth, h: img.naturalHeight }); },
      () => { e.status = 'error'; },
    ).then(() => listeners.forEach((fn) => fn(ref)));
    img.src = artUrl(ref);
    cache.set(ref, e);
  }
  return e;
}
export const settled = (refs) => Promise.all(refs.filter(Boolean).map((r) => getImage(r).done));

const logoImage = new Image();
logoImage.src = new URL('../page/logo.png', import.meta.url).href;
export const logo = { img: logoImage, ready: logoImage.decode().catch(() => {}) };
