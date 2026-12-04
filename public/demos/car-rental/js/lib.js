/* Shared toolkit: safe HTML templating, money and Muscat-time helpers, icons, modal, toast,
 * and the small UI vocabulary (card, stat card, badge, plate chip, table) every page reuses. */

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

/* ---- money: integer baisa (1 rial = 1000 baisa), 3 decimals ---- */
export const BAISA = 1000;
export function money(baisa) {
  const r = Math.round(baisa || 0);
  const sign = r < 0 ? '-' : '';
  const abs = Math.abs(r);
  const whole = new Intl.NumberFormat('en-US').format(Math.floor(abs / BAISA));
  return `${sign}${whole}.${String(abs % BAISA).padStart(3, '0')} OMR`;
}
export function toBaisa(input) {
  const s = String(input ?? '').trim();
  if (s === '') return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * BAISA) : NaN;
}
export const readBaisa = (v) => { const b = toBaisa(v); return Number.isFinite(b) && b > 0 ? b : 0; };
export const toRials = (b) => (Math.round(b || 0) / BAISA).toFixed(3);
export const km = (n) => `${Number(n || 0).toLocaleString('en-US')} km`;

/* ---- time: the business runs on Muscat time; dates are YYYY-MM-DD, times HH:MM, kept apart ---- */
const TZ = 'Asia/Muscat';
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hmFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const todayStr = () => ymdFmt.format(new Date());
export const nowTimeStr = () => hmFmt.format(new Date());
export const nowParts = () => { const d = new Date(); return { date: ymdFmt.format(d), time: hmFmt.format(d) }; };
const utc = (ymd) => Date.parse(ymd.slice(0, 10) + 'T00:00:00Z');
export const addDays = (ymd, n) => new Date(utc(ymd) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
/** Charged days: a same-day rental still counts as one. */
export const rentalDays = (start, end) => Math.max(1, daysBetween(start, end));
export function minutesBetween(fromDate, fromTime, toDate, toTime) {
  const stamp = (d, t, fb) => Date.parse(`${d.slice(0, 10)}T${t && /^\d{2}:\d{2}/.test(t) ? t.slice(0, 5) : fb}:00Z`);
  return Math.round((stamp(toDate, toTime, '00:00') - stamp(fromDate, fromTime, '23:59')) / 60000);
}
const dFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
export const formatDate = (ymd) => (ymd ? dFmt.format(new Date(utc(ymd))) : '—');
export function formatTime(hhmm) {
  if (!hhmm) return '—';
  const [h, m] = hhmm.split(':').map(Number);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export const formatDateTime = (ymd, hhmm) => (!ymd ? '—' : hhmm ? `${formatDate(ymd)} · ${formatTime(hhmm)}` : formatDate(ymd));
export const monthLabel = (ym) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(utc(ym + '-01')));

/* ---- query string of the current hash route ---- */
export function query() {
  const q = location.hash.split('?')[1] || '';
  return Object.fromEntries(new URLSearchParams(q));
}
export const go = (path) => {
  const target = '#/' + path.replace(/^#?\/?/, '');
  if (location.hash === target) rerender(); else location.hash = target;
};
/** Re-render the current page after an in-place change (recording a payment, adding an expense…). */
export const rerender = () => window.dispatchEvent(new Event('app:render'));
/** Run a store action; show its error inline (or as a toast) instead of throwing. Returns true on success. */
export function attempt(fn, errEl) {
  try { fn(); return true; } catch (e) {
    if (errEl) { errEl.textContent = e.message; errEl.hidden = false; errEl.scrollIntoView({ block: 'nearest' }); } else toast(e.message, 'error');
    return false;
  }
}

/* ---- toast (errors and the odd notice; success is silent, as in the real app) ---- */
export function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = message;
  el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  document.getElementById('toasts').append(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, kind === 'error' ? 5000 : 2600);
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
    setTimeout(() => back.remove(), 140);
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

/** The real app uses the browser's confirm() for destructive acts; the demo uses a small dialog instead. */
export function confirmDialog(message, { title = 'Are you sure?', ok = 'Delete', danger = true } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const m = openModal(html`
      <h2 class="modal-title">${title}</h2>
      <p class="modal-text">${message}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-close autofocus>Cancel</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${ok}</button>
      </div>`, { label: title, onClose: () => { if (!answered) resolve(false); } });
    m.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; m.close(); resolve(true); });
  });
}

/* ---- icons: 1.8-stroke line set, currentColor ---- */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="8" height="10" rx="1.5"/><rect x="14" y="3" width="7" height="6" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="8" height="5" rx="1.5"/>',
  rentals: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4"/><path d="M10 12h6M10 16h6"/>',
  cars: '<path d="M4 15l1.4-4.2A2 2 0 0 1 7.3 9.5h9.4a2 2 0 0 1 1.9 1.3L20 15"/><path d="M3.5 15h17a1 1 0 0 1 1 1v2.5h-2"/><path d="M2.5 18.5v-2.5a1 1 0 0 1 1-1"/><circle cx="7.5" cy="18.5" r="1.6"/><circle cx="16.5" cy="18.5" r="1.6"/><path d="M9.1 18.5h5.8"/>',
  customers: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c.5-3.5 2.8-5.2 5.5-5.2s5 1.7 5.5 5.2"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.6c2.3.2 4 1.7 4.5 4.4"/>',
  money: '<rect x="2.5" y="6.5" width="19" height="11" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5h.01M18 14.5h.01"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 2.8v4M16 2.8v4"/><path d="M7.5 13.5h4M7.5 16.8h6.5"/>',
  guides: '<path d="M3 19h18"/><path d="M5.5 19l5-9 3 5.2 2-3.2 3 7"/><circle cx="17.5" cy="6.5" r="1.8"/>',
  bell: '<path d="M18 8.5a6 6 0 1 0-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5"/><path d="M13.7 19a2 2 0 0 1-3.4 0"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7v-7Z"/>',
};
export const icon = (name, size = 18) =>
  raw(`<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);

/* ---- UI vocabulary (mirrors components/ui.tsx of the real app) ---- */
export const card = (inner, cls = '') => html`<div class="card ${cls}">${inner}</div>`;
export const cardHeader = (title, action = '') => html`<div class="card-head"><h2>${title}</h2>${action}</div>`;
export const stat = (label, value, tone = 'default') => html`
  <div class="card stat tone-${tone}"><span class="stat-bar"></span>
    <div class="stat-label">${label}</div><div class="stat-value">${value}</div></div>`;
export const badge = (text, tone = 'default') => html`<span class="badge badge-${tone}">${text}</span>`;
/** Every plate renders as a licence-plate chip: white body, mono digits, blue OMN band. */
export const plate = (value, size = 'sm') => html`<span class="plate plate-${size}" dir="ltr"><span class="plate-band">OMN</span><span class="plate-num">${value}</span></span>`;
export const empty = (text) => html`<div class="empty">${icon('cars', 32)}<div>${text}</div></div>`;
export function table(headers, rows) {
  return html`<div class="tbl-wrap"><table class="tbl"><thead><tr>${headers.map((h) => html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>`;
}
export const linkBtn = (href, label, variant = 'primary') => html`<a class="btn btn-${variant}" href="#/${href}">${label}</a>`;
export const field = (label, control, { required = false, cls = '' } = {}) =>
  html`<label class="field ${cls}"><span class="field-label">${label}${required ? html`<span class="req"> *</span>` : ''}</span>${control}</label>`;
export const options = (list, selected) => list.map(([v, l]) => html`<option value="${v}" ${String(v) === String(selected ?? '') ? 'selected' : ''}>${l}</option>`);
export function detail(label, value) { return html`<div><dt>${label}</dt><dd>${value}</dd></div>`; }

export function sparkline(points) {
  const w = 200, h = 44, pad = 3;
  const max = Math.max(...points, 1);
  const step = points.length > 1 ? (w - pad * 2) / (points.length - 1) : 0;
  const xy = points.map((v, i) => [pad + i * step, h - pad - (v / max) * (h - pad * 2)]);
  const line = xy.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${(pad + (points.length - 1) * step).toFixed(1)},${h - pad} L${pad},${h - pad} Z`;
  const last = xy[xy.length - 1];
  return raw(`<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${area}" class="spark-area"/><path d="${line}" class="spark-line"/>${last ? `<circle cx="${last[0]}" cy="${last[1]}" r="3" class="spark-dot"/>` : ''}</svg>`);
}

export const FUEL = [['', ''], ['full', 'Full'], ['3/4', '3/4'], ['1/2', '1/2'], ['1/4', '1/4'], ['empty', 'Empty']];
export const METHODS = [['cash', 'Cash'], ['transfer', 'Bank transfer'], ['card', 'Card'], ['mobile', 'Mobile payment']];
export const METHOD_LABEL = Object.fromEntries(METHODS);
export const PAY_TYPE_LABEL = { rent: 'Rent payment', deposit: 'Deposit received', deposit_refund: 'Deposit refund', other: 'Other' };

/** Read a form into a plain object of trimmed strings. */
export const formData = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]));
