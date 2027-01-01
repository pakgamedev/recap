// Holds the recap being edited, its undo history, and what the editor is looking at.

const listeners = new Set();
let past = [], lastKey = null, lastAt = 0, saveTimer = 0, edits = 0;

export const ui = {
  tab: 'slide', slide: null, view: 'slides', device: 'desktop', openGame: null, focus: null, search: '', pick: '',
  link: { text: '', busy: false, error: '' }, busy: '', saved: 'Saved', years: [], published: [],
};
export const store = { s: null };

/** what: { panel } says whether the side panel must be rebuilt. */
export const onChange = (fn) => listeners.add(fn);
export const notify = (what = {}) => listeners.forEach((fn) => fn({ panel: true, ...what }));

export async function api(path, body) {
  const json = body !== undefined && !(body instanceof Blob);
  const r = await fetch(`/api/${path}`, body === undefined ? {} : { method: 'POST', headers: { 'X-Recap': '1' }, body: json ? JSON.stringify(body) : body });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'The editor server did not answer.');
  return d;
}

function scheduleSave() {
  edits++;
  ui.saved = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}
export async function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  const at = edits;
  try {
    await api(`${store.s.year}/save`, store.s);
    if (at === edits) ui.saved = 'Saved';
  } catch {
    ui.saved = 'Not saved. Is recap.py still running?';
    if (!saveTimer) saveTimer = setTimeout(saveNow, 3000);
  }
  notify({ panel: false });
}
export const unsaved = () => ui.saved !== 'Saved';
/** Last words when the tab closes: a request that outlives the page. */
export function saveOnExit() {
  if (unsaved() && store.s) fetch(`/api/${store.s.year}/save`, { method: 'POST', headers: { 'X-Recap': '1' }, body: JSON.stringify(store.s), keepalive: JSON.stringify(store.s).length < 60000 });
}

/** Change the recap. Quick changes that share a `key`, like dragging one slider, are one undo step. */
export function commit(fn, { panel = true, key = null } = {}) {
  const now = Date.now();
  if (!key || key !== lastKey || now - lastAt > 1200) {
    past.push(JSON.stringify(store.s));
    if (past.length > 80) past.shift();
  }
  lastKey = key;
  lastAt = now;
  fn(store.s);
  scheduleSave();
  notify({ panel });
}
export const canUndo = () => past.length > 0;
export function undo() {
  if (!past.length) return;
  store.s = JSON.parse(past.pop());
  lastKey = null;
  scheduleSave();
  notify();
}
export function reset(s) { store.s = s; past = []; lastKey = null; ui.saved = 'Saved'; }
