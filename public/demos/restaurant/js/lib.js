/* Shared toolkit: safe HTML templating, money, dates, API client, modal, toast, icons, receipt. */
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

/* ---- shared state ---- */
export const state = { user: null, config: null };
export const can = (perm) => !!state.user?.perms.includes(perm);
export const canAny = (...perms) => perms.some(can);

/* ---- money: integer baisa, OMR has 3 decimals ---- */
export const money = (b) => (b / 1000).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
export const omr = (b) => `OMR ${money(b)}`;
export function parseMoney(text) {
  const n = Number(String(text).replace(/,/g, '').trim());
  return String(text).trim() !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) : NaN;
}

/* ---- dates (Asia/Muscat) ---- */
const TZ = 'Asia/Muscat';
const dtf = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true });
const tf = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: true });
export const fmtDate = (iso) => dtf.format(new Date(iso));
export const fmtTime = (iso) => tf.format(new Date(iso));
export const todayISO = () => new Date(Date.now() + 4 * 3600_000).toISOString().slice(0, 10);
export const daysAgoISO = (n) => new Date(Date.now() + 4 * 3600_000 - n * 86400_000).toISOString().slice(0, 10);
export const elapsedMin = (iso) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
export const fmtElapsed = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);

/* ---- API client: the "server" is store.js running in the page ---- */
export class ApiError extends Error { constructor(message, status) { super(message); this.status = status; } }
export const hooks = { onUnauthorized: () => {} };
const server = createStore();

export async function api(path, { method = 'GET', body } = {}) {
  const res = server.handle(method, path, body);
  if (res.status >= 400) {
    if (res.status === 401 && !['/login', '/me'].includes(path)) hooks.onUnauthorized();
    throw new ApiError(res.data?.error || 'Request failed', res.status);
  }
  return res.data;
}
export const resetDemoData = () => server.reset();
export const refreshFromStorage = () => server.refresh();

/* ---- toast ---- */
export function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = message;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, kind === 'error' ? 4500 : 3000);
}

/* ---- modal ---- */
export function openModal(content, { size = '', label = 'Dialog', onClose, sheet = false } = {}) {
  const back = document.createElement('div');
  back.className = 'backdrop' + (sheet ? ' as-sheet' : '');
  const box = document.createElement('div');
  box.className = 'modal ' + size;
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
    setTimeout(() => back.remove(), 150);
    opener?.focus?.();
    onClose?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') {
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

/* ---- icons (lucide-style strokes, as in the product) ---- */
export const icons = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  pos: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  orders: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M12 11h4M12 16h4M8 11h.01M8 16h.01"/>',
  kitchen: '<path d="M6 13.87A4 4 0 0 1 7.41 6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6 4 4 0 0 1 18 13.87V21H6z"/><path d="M6 17h12"/>',
  menu: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  tables: '<path d="M7 18v-6a5 5 0 1 1 10 0v6M5 21a2 2 0 0 1-2-2v-6a2 2 0 0 1 4 0v3h10v-3a2 2 0 1 1 4 0v6a2 2 0 0 1-2 2z"/>',
  register: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  reports: '<path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  collapse: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M16 15l-3-3 3-3"/>',
  expand: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M14 9l3 3-3 3"/>',
  burger: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01"/>',
  wifi: '<path d="M12 20h.01M2 8.82a15 15 0 0 1 20 0M5 12.86a10 10 0 0 1 14 0M8.5 16.43a5 5 0 0 1 7 0"/>',
  dine: '<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7M2.1 21.8l6.4-6.3M19 5l-7 7"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"/>',
  chair: '<path d="M7 18v-6a5 5 0 1 1 10 0v6M5 21a2 2 0 0 1-2-2v-6a2 2 0 0 1 4 0v3h10v-3a2 2 0 1 1 4 0v6a2 2 0 0 1-2 2z"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  trash: '<path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  note: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  transfer: '<path d="m16 3 4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16"/>',
  split: '<path d="M16 3h5v5M8 3H3v5M12 22v-8.3a4 4 0 0 0-1.17-2.83L3 3M15 9l6-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  chevUp: '<path d="m18 15-6-6-6 6"/>',
  chevLeft: '<path d="m15 18-6-6 6-6"/>',
  chevRight: '<path d="m9 18 6-6-6-6"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17M16 7h6v6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  pencil: '<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5zM15 5l4 4"/>',
  eye: '<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61M2 2l20 20M14.12 14.12a3 3 0 1 1-4.24-4.24"/>',
  doorOpen: '<path d="M13 4h3a2 2 0 0 1 2 2v14M2 20h3M13 20h9M10 12v.01M13 4.56v16.157a.5.5 0 0 1-.65.477l-5.7-1.627A1 1 0 0 1 6 18.61V5.4a1 1 0 0 1 .65-.937l5.7-2.07A.5.5 0 0 1 13 2.86z"/>',
  doorClosed: '<path d="M18 20V6a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14M2 20h20M14 12v.01"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5M12 7v5l4 2"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5"/>',
  arrowUp: '<path d="m5 12 7-7 7 7M12 19V5"/>',
  arrowDown: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
};
export const icon = (name, size = 20, cls = '') =>
  raw(`<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || ''}</svg>`);

/* ---- labels ---- */
export const STATUS_LABEL = {
  pending: 'Pending', confirmed: 'Confirmed', preparing: 'Preparing', ready: 'Ready', served: 'Served',
  completed: 'Completed', cancelled: 'Cancelled', not_picked_up: 'Not Picked Up',
};
export const METHOD_LABEL = { cash: 'Cash', card: 'Card', transfer: 'Transfer' };
export const ROLE_LABEL = { owner: 'Owner', cashier: 'Cashier', waiter: 'Waiter', kitchen_staff: 'Kitchen Staff' };
export const typeBadge = (o) => (o.type === 'dine_in'
  ? html`<span class="pill pill-blue">${icon('dine', 12)} Dine In</span>`
  : html`<span class="pill pill-purple">${icon('bag', 12)} Takeaway</span>`);

/* ---- receipt (mirrors components/receipt/receipt-template.tsx, English only) ---- */
export function receipt(o) {
  const cfg = state.config;
  const change = o.payments.filter((p) => p.method === 'cash').reduce((s, p) => s + (p.change || 0), 0);
  return html`
    <div class="receipt" id="print-root">
      <div class="r-head">
        <p class="r-brand">${cfg.restaurant}</p>
        <p>${cfg.branch}</p>
        <p class="r-dim">Simplified Tax Invoice</p>
      </div>
      <div class="r-rule"></div>
      <div class="r-row"><span>Order #</span><b>${o.number}</b></div>
      <div class="r-row"><span>Date</span><span>${fmtDate(o.created_at)}</span></div>
      <div class="r-row"><span>Type</span><span>${o.type === 'dine_in' ? 'Dine In' : 'Takeaway'}</span></div>
      ${o.table ? html`<div class="r-row"><span>Table</span><span>${o.table.number}</span></div>` : ''}
      <div class="r-rule"></div>
      <table class="r-items">
        <thead><tr><th>Item</th><th>Qty</th><th>Total</th></tr></thead>
        <tbody>${o.items.map((l) => html`
          <tr><td>${l.name}${l.modifiers.length ? html`<div class="r-dim">+ ${l.modifiers.map((m) => m.name).join(', ')}</div>` : ''}</td>
          <td>${l.qty}</td><td>${money(l.subtotal)}</td></tr>`)}</tbody>
      </table>
      <div class="r-rule"></div>
      <div class="r-row"><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
      <div class="r-row"><span>VAT (5%)</span><span>${money(o.vat)}</span></div>
      <div class="r-row r-total"><span>Total OMR</span><span>${money(o.total)}</span></div>
      ${o.payments.length ? html`<div class="r-rule"></div>
        ${o.payments.map((p) => html`<div class="r-row"><span>${METHOD_LABEL[p.method]}</span><span>${money(p.method === 'cash' && p.received ? p.received : p.amount)}</span></div>`)}
        ${change > 0 ? html`<div class="r-row"><b>Change</b><b>${money(change)}</b></div>` : ''}`
      : html`<div class="r-rule"></div><p class="r-center"><b>UNPAID</b></p>`}
      ${o.status === 'cancelled' ? html`<p class="r-center"><b>CANCELLED</b></p>` : ''}
      <div class="r-rule"></div>
      <p class="r-center">Thank you for dining with us</p>
    </div>`;
}

export function showReceipt(o) {
  const m = openModal(html`
    <div class="modal-head"><h3>Receipt — ${o.number}</h3><button class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
    ${receipt(o)}
    <div class="modal-actions"><button class="btn btn-outline" data-close>Close</button><button class="btn btn-primary" id="do-print">${icon('printer', 16)} Print</button></div>`,
  { size: 'sm', label: 'Receipt preview' });
  m.el.querySelector('#do-print').addEventListener('click', () => window.print());
}
