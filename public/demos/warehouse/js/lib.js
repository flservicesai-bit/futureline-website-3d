/* Shared toolkit: safe HTML templating, money and dates, API client, modal, toast, icons. */
import { createStore } from './store.js';

/* ---- auto-escaping html`` template ---- */
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Safe(String(s));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const render = (v) => (v instanceof Safe ? v.s : Array.isArray(v) ? v.map(render).join('') : v == null || v === false ? '' : esc(v));
export function html(strings, ...vals) {
  let out = strings[0];
  vals.forEach((v, i) => { out += render(v) + strings[i + 1]; });
  return new Safe(out);
}
export const mount = (el, safe) => { el.innerHTML = safe.s; return el; };

/* ---- session state ---- */
export const state = { user: null, config: null };
export const can = (perm) => !!state.user?.perms.includes(perm);

/* ---- numbers (OMR has 3 decimals) ---- */
const f3 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const f2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const money = (v) => (Number.isFinite(v) ? f3.format(r3(v)) : '—');
export const omr = (v) => `OMR ${money(v)}`;
export const usd = (v) => `$${f2.format(v)}`;
export const num = (v) => f0.format(v);
export const pct = (v) => (Number.isFinite(v) ? `${Math.round(v * 100)}%` : '—');
export const toNum = (v) => (v === '' || v == null ? 0 : Number(v) || 0);

/* ---- dates: YYYY-MM-DD shown as-is in the calendar, timestamps shown in Muscat time ---- */
const dDay = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const dStamp = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Muscat', day: 'numeric', month: 'short', year: 'numeric' });
export function fmtDate(v) {
  if (!v) return '—';
  return v.length <= 10 ? dDay.format(new Date(v + 'T00:00:00Z')) : dStamp.format(new Date(v));
}
export const todayLocal = () => new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10);

/* ---- labels (from the original's dictionary) ---- */
export const T = {
  types: { gear: 'Gear', accessory: 'Accessory' },
  typesPlural: { gear: 'Camping gear', accessory: 'Accessories' },
  categories: {
    tent: 'Tent', cooler: 'Cooler', grill: 'Grill / BBQ', furniture: 'Camp furniture', sleeping: 'Sleeping', shade: 'Shade & gazebo',
    lighting: 'Lighting', tent_acc: 'Tent accessories', cooking: 'Cooking', water: 'Water', bags: 'Bags', other: 'Other',
  },
  countries: { OM: 'Oman', AE: 'UAE', SA: 'Saudi Arabia', QA: 'Qatar', BH: 'Bahrain', KW: 'Kuwait', OTHER: 'Other' },
  channels: { store: 'Store', instagram: 'Instagram', whatsapp: 'WhatsApp', website: 'Website', wholesale: 'Wholesale', other: 'Other' },
  shipmentStatus: { ordered: 'Ordered', production: 'In production', shipped: 'Shipped', arrived: 'Arrived at port', received: 'Received', cancelled: 'Cancelled' },
  movementKinds: { opening: 'Opening stock', receive: 'Received', sale: 'Sold', adjust: 'Adjustment' },
};
export const shipmentTone = { ordered: 'gray', production: 'violet', shipped: 'blue', arrived: 'orange', received: 'green', cancelled: 'red' };
export const badge = (tone, text) => html`<span class="badge b-${tone}">${text}</span>`;
export function stockBadge(p) {
  if (p.onHand <= 0) return badge('red', 'Out of stock');
  if (p.onHand <= p.reorderLevel) return badge('orange', 'Low');
  return '';
}

/* ---- product thumbnail: no photos in the demo, a tinted category glyph instead ---- */
const GLYPH = {
  tent: '<path d="M3 19 12 5l9 14H3Z"/><path d="M12 5v14M9 19l3-5 3 5"/>',
  cooler: '<rect x="4" y="8" width="16" height="11" rx="2"/><path d="M4 12h16M9 8V6h6v2"/>',
  grill: '<path d="M4 10h16a8 8 0 0 1-16 0Z"/><path d="M8 18l-2 3M16 18l2 3M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2"/>',
  furniture: '<path d="M6 4v16M18 4v16M6 11h12M6 16h12"/>',
  sleeping: '<rect x="4" y="5" width="16" height="15" rx="6"/><path d="M8 9h8"/>',
  shade: '<path d="M3 10 12 4l9 6H3Z"/><path d="M5 10v10M19 10v10"/>',
  lighting: '<path d="M9 3h6v3H9zM8 6h8v10a4 4 0 0 1-8 0V6Z"/><path d="M12 10v3"/>',
  tent_acc: '<path d="M12 3v18M8 7l4-4 4 4M9 21h6"/>',
  cooking: '<path d="M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6v-3ZM20 12h2M9 7c0-1 1-1 1-2M14 7c0-1 1-1 1-2"/>',
  water: '<path d="M7 5h10l1 3v12H6V8l1-3ZM10 3h4v2h-4z"/><path d="M9 13h6"/>',
  bags: '<path d="M6 8h12l-1 13H7L6 8Z"/><path d="M8 8V5h8v3M6 11h12"/>',
  other: '<path d="M3 8l9-5 9 5v8l-9 5-9-5V8Z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
};
export const thumb = (p, size = 'md') => html`<span class="thumb thumb-${size} ${p.type === 'gear' ? 't-gear' : 't-acc'}" aria-hidden="true">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${raw(GLYPH[p.category] || GLYPH.other)}</svg></span>`;

/* ---- API client: the "server" is store.js running in the page (see its header) ---- */
export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}
export const hooks = { onUnauthorized: () => {} };
const server = createStore();
export async function api(path, { method = 'GET', body } = {}) {
  const res = server.handle(method, path, body);
  if (res.status >= 400) {
    if (res.status === 401 && path !== '/login' && path !== '/me') hooks.onUnauthorized();
    throw new ApiError(res.data?.error || 'Request failed', res.status, res.data?.code);
  }
  return res.data;
}
export const resetDemoData = () => server.reset();

/* ---- toast ---- */
export function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = message;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, kind === 'error' ? 5000 : 2800);
}

/* ---- modal ---- */
export function openModal(content, { label = 'Dialog', onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'backdrop';
  const box = document.createElement('div');
  box.className = 'modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', label);
  box.innerHTML = content.s;
  back.append(box);
  const opener = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    back.classList.add('out');
    setTimeout(() => back.remove(), 160);
    opener?.focus?.();
    onClose?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') {
      const f = [...box.querySelectorAll('button,[href],input,select,textarea')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  box.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(back);
  (box.querySelector('[autofocus]') || box.querySelector('button'))?.focus();
  return { el: box, close };
}

/** Yes/no dialog (the original used the browser's confirm()). Resolves true when confirmed. */
export function confirmDialog({ title, body, ok = 'Confirm', tone = 'primary' }) {
  return new Promise((resolve) => {
    let answered = false;
    const m = openModal(html`
      <h2 class="modal-title">${title}</h2>
      <p class="modal-body">${body}</p>
      <div class="modal-actions">
        <button type="button" class="btn secondary" data-close>Cancel</button>
        <button type="button" class="btn ${tone}" data-ok autofocus>${ok}</button>
      </div>`, { label: title, onClose: () => { if (!answered) resolve(false); } });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; resolve(true); m.close(); });
  });
}

/** Turn a form into a plain object (no FormData quirks for numbers). */
export const formObject = (form) => Object.fromEntries(new FormData(form).entries());

/* ---- icons (stroke paths from the original's sidebar) ---- */
export const icons = {
  dashboard: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z"/>',
  products: '<path d="M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10"/>',
  shipments: '<path d="M3 16l2 4h14l2-4M5 16V9h14v7M8 9V5h8v4M2 16h20"/>',
  sales: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
  logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};
export const icon = (name, size = 20) =>
  raw(`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`);

/* ---- small layout helpers shared by views ---- */
export const pageHeader = ({ title, subtitle, actions, back }) => html`
  <div class="page-head">
    <div class="ph-text">
      ${back ? html`<a class="back no-print" href="${back.href}">← ${back.label}</a>` : ''}
      <h1>${title}</h1>
      ${subtitle ? html`<p class="sub">${subtitle}</p>` : ''}
    </div>
    ${actions ? html`<div class="ph-actions no-print">${actions}</div>` : ''}
  </div>`;
export const stat = ({ label, value, sub, tone = '' }) => html`
  <div class="stat ${tone}"><p class="stat-l">${label}</p><p class="stat-v tabular">${value}</p>${sub ? html`<p class="stat-s">${sub}</p>` : ''}</div>`;
export const card = ({ title, action, body, cls = '', bodyCls = 'pad' }) => html`
  <section class="card ${cls}">
    ${title ? html`<header class="card-h"><h2>${title}</h2>${action || ''}</header>` : ''}
    <div class="${bodyCls}">${body}</div>
  </section>`;
export const empty = (text) => html`<p class="empty">${text}</p>`;
