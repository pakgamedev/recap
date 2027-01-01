// Small DOM helpers, tooltips and drag sorting.

import { icon } from './icons.js';

/** h('button.primary', { onclick }, 'Save') */
export function h(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.');
  const e = document.createElement(tag || 'div');
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') e[k] = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}
export const svg = (name, size) => h('span.icon', { html: icon(name, size) });

/** A button that is only an icon. The label is its screen reader name and tooltip. */
export function iconButton(name, label, onclick, { pressed, k, disabled, cls = '', tip } = {}) {
  return h(`button.ib${cls ? '.' + cls : ''}`, {
    type: 'button', onclick, disabled, 'aria-label': label, 'data-tip': tip || label, 'data-k': k,
    'aria-pressed': pressed === undefined ? null : String(pressed),
  }, svg(name));
}

let fieldId = 0;
export function field(label, control, extra) {
  control.id ||= `f${++fieldId}`;
  return h('div.field', {}, h('div.label', {}, h('label', { for: control.id }, label), extra), control);
}

/* ---- tooltips: hover, keyboard focus, or a long press on touch ---- */

let tipEl, hoverTimer, pressTimer, swallowClick = false, lastPress = 0;
function showTip(target) {
  const text = target.getAttribute('data-tip');
  if (!text) return;
  tipEl ||= document.body.appendChild(h('div.tip', { role: 'tooltip', 'aria-hidden': 'true' }));
  tipEl.textContent = text;
  tipEl.classList.add('on');
  const r = target.getBoundingClientRect(), t = tipEl.getBoundingClientRect();
  const x = Math.min(innerWidth - t.width - 8, Math.max(8, r.left + r.width / 2 - t.width / 2));
  const above = r.top - t.height - 8;
  tipEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(above > 4 ? above : r.bottom + 8)}px)`;
}
function hideTip() {
  clearTimeout(hoverTimer);
  clearTimeout(pressTimer);
  tipEl?.classList.remove('on');
}
export function setupTooltips() {
  const at = (e) => e.target.closest?.('[data-tip]');
  document.addEventListener('pointerover', (e) => {
    // A click often redraws the button under the pointer. That is not a new hover.
    const t = e.pointerType === 'mouse' && Date.now() - lastPress > 700 && at(e);
    if (t) { hideTip(); hoverTimer = setTimeout(showTip, 350, t); }
  });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && at(e)) hideTip(); });
  document.addEventListener('focusin', (e) => { const t = at(e); if (t?.matches(':focus-visible')) showTip(t); });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('pointerdown', (e) => {
    hideTip();
    swallowClick = false;
    lastPress = Date.now();
    const t = e.pointerType !== 'mouse' && at(e);
    if (t) pressTimer = setTimeout(() => { swallowClick = true; showTip(t); }, 480);
  });
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { clearTimeout(pressTimer); if (swallowClick) setTimeout(hideTip, 1800); });
  document.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && (Math.abs(e.movementX) > 4 || Math.abs(e.movementY) > 4)) clearTimeout(pressTimer); });
  document.addEventListener('click', (e) => { if (swallowClick) { e.preventDefault(); e.stopPropagation(); swallowClick = false; } }, true);
  document.addEventListener('contextmenu', (e) => { if (swallowClick) e.preventDefault(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideTip(); });
  document.addEventListener('scroll', hideTip, true);
}

/**
 * Drag to reorder. `handle` limits where a drag may start.
 * onMove(from, to) is called once, on drop.
 */
export function sortable(list, { item, handle, horizontal = false, onMove }) {
  list.addEventListener('pointerdown', (e) => {
    if (e.button || !(handle ? e.target.closest(handle) : e.pointerType === 'mouse')) return;
    const el = e.target.closest(item);
    if (!el || el.parentElement !== list) return;
    const items = [...list.querySelectorAll(`:scope > ${item}`)], from = items.indexOf(el);
    const boxes = items.map((i) => i.getBoundingClientRect());
    const pos = (ev) => (horizontal ? ev.clientX : ev.clientY), start = pos(e);
    const lo = horizontal ? 'left' : 'top', size = horizontal ? 'width' : 'height';
    let to = from, dragging = false;
    const move = (ev) => {
      const d = pos(ev) - start;
      if (!dragging) {
        if (Math.abs(d) < 5) return;
        dragging = true;
        el.classList.add('dragging');
        list.classList.add('sorting');
      }
      ev.preventDefault();
      const centre = boxes[from][lo] + boxes[from][size] / 2 + d;
      to = boxes.filter((b, i) => i !== from && b[lo] + b[size] / 2 < centre).length;
      const step = boxes[from][size] + (boxes[1] ? Math.max(0, boxes[1][lo] - boxes[0][lo] - boxes[0][size]) : 0);
      items.forEach((it, i) => {
        const shift = i === from ? d : i > from && i <= to ? -step : i < from && i >= to ? step : 0;
        it.style.transform = shift ? `translate${horizontal ? 'X' : 'Y'}(${shift}px)` : '';
      });
    };
    const end = (ev) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      items.forEach((it) => { it.style.transform = ''; });
      el.classList.remove('dragging');
      list.classList.remove('sorting');
      if (!dragging) return;
      // The click that follows a drag should not also select the item.
      const stop = (c) => { c.preventDefault(); c.stopPropagation(); };
      addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => removeEventListener('click', stop, true), 50);
      if (ev.type === 'pointerup' && to !== from) onMove(from, to);
    };
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
}

/** Ask for an image file. */
export function pickImage() {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: 'image/*' });
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}

let toastTimer;
export function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 4200);
}
