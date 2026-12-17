/* Tiny shared toolkit: safe HTML templating, money, dates, API client, modal, toast. */
import { createStore } from './store.js';

/* ---- auto-escaping html`` template: every ${value} is escaped unless it is itself html`` / raw() ---- */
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

/* ---- shared state ---- */
export const state = { user: null, config: null };
export const can = (perm) => !!state.user?.perms.includes(perm);
export const canAny = (...perms) => perms.some(can);

/* ---- money (integer baisa; OMR has 3 decimals) ---- */
export const money = (b) => (b / 1000).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
export const omr = (b) => `${state.config?.currency ?? 'OMR'} ${money(b)}`;
export function parseMoney(text) {
  const n = Number(String(text).replace(/,/g, '').trim());
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) : NaN;
}
export const orderNo = (id) => `#${String(id).padStart(5, '0')}`;

const TZ = 'Asia/Muscat';
const dtf = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const dtfFull = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' });
const dfShort = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric' });
export const fmtDate = (iso) => dtf.format(new Date(iso));
export const fmtDateFull = (iso) => dtfFull.format(new Date(iso));
export const fmtDay = (ymd) => dfShort.format(new Date(ymd + 'T00:00:00Z'));

/* ---- API client ----
 * The original called a Node server over HTTP (/api/...). In this static demo the "server" is
 * store.js, running in the page and persisting to localStorage; the call shape and errors are the same. */
export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}
export const hooks = { onUnauthorized: () => {} };
const server = createStore();

export async function api(path, { method = 'GET', body } = {}) {
  const res = server.handle(method, path, body);
  const data = res.data;
  if (res.status >= 400) {
    if (res.status === 401 && path !== '/login' && path !== '/me') hooks.onUnauthorized();
    throw new ApiError(data?.error || 'Request failed', res.status, data?.code);
  }
  return data;
}

/** Wipe this browser's demo data and re-seed it (also signs out). */
export const resetDemoData = () => server.reset();

/** Random id for idempotency keys; crypto.randomUUID needs a secure context, so fall back if absent. */
export const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID()
  : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);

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
export function openModal(content, { wide = false, label = 'Dialog', onClose } = {}) {
  const back = document.createElement('div');
  back.className = 'backdrop';
  const box = document.createElement('div');
  box.className = 'modal' + (wide ? ' wide' : '');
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
    if (e.key === 'Tab') { // keep focus inside the dialog
      const f = [...box.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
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
  (box.querySelector('[autofocus]') || box.querySelector('input,select,textarea,button'))?.focus();
  return { el: box, close };
}

export const debounce = (fn, ms = 200) => {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
};

export const icons = {
  sell: '<path d="M4 7h16l-1.5 9.5a2 2 0 0 1-2 1.7H7.5a2 2 0 0 1-2-1.7L4 7Z"/><path d="M8 7V6a4 4 0 0 1 8 0v1"/>',
  orders: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>',
  products: '<path d="M3 8l9-5 9 5v8l-9 5-9-5V8Z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  reports: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.8c1.7.8 2.7 2.4 3 5.2"/>',
  logout: '<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7v-7Z"/>',
  bag: '<path d="M4 7h16l-1.5 9.5a2 2 0 0 1-2 1.7H7.5a2 2 0 0 1-2-1.7L4 7Z"/>',
  dashboard: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  receiptIc: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/>',
  ticket: '<path d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V7Z"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14"/><path d="M5 19l7-7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  star: '<path d="m12 3.8 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8L12 3.8Z"/>',
};
export const icon = (name, size = 20) =>
  raw(`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`);

/* ---- receipt (shared by checkout + order detail) ---- */
export function receipt(o) {
  const cfg = state.config;
  return html`
    <div class="paper-receipt" id="print-root">
      <div class="r-brand">${cfg.store_name}</div>
      <div class="r-sub">Muscat · Sultanate of Oman</div>
      <div class="r-meta">
        <span>${orderNo(o.id)}</span><span>${fmtDateFull(o.created_at)}</span>
        <span>Served by ${o.cashier.name}</span>
      </div>
      ${o.status === 'refunded' ? html`<div class="r-stamp">REFUNDED</div>` : ''}
      <hr>
      ${o.items.map((i) => html`
        <div class="r-line"><span>${i.qty} × ${i.name}</span><span>${money(i.line_total)}</span></div>
        ${i.qty > 1 ? html`<div class="r-note">@ ${money(i.unit_price)}</div>` : ''}`)}
      <hr>
      <div class="r-row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
      ${o.discount ? html`<div class="r-row"><span>Discount ${o.discount_pct}%</span><span>−${money(o.discount)}</span></div>` : ''}
      <div class="r-row"><span>incl. VAT ${state.config.tax_bp / 100}%</span><span>${money(o.tax)}</span></div>
      <div class="r-row r-total"><span>TOTAL ${cfg.currency}</span><span>${money(o.total)}</span></div>
      <hr>
      <div class="r-row"><span>${o.payment_method === 'cash' ? 'Cash' : 'Card'}</span><span>${money(o.tendered)}</span></div>
      ${o.payment_method === 'cash' ? html`<div class="r-row"><span>Change</span><span>${money(o.change)}</span></div>` : ''}
      ${o.status === 'refunded' ? html`<div class="r-note">Refund reason: ${o.refund_reason}</div>` : ''}
      <div class="r-thanks">Thank you · شكراً لكم</div>
    </div>`;
}
