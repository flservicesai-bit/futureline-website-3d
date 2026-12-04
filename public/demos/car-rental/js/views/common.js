import { html, badge, plate, money, formatDate, formatTime, nowParts } from '../lib.js';
import * as store from '../store.js';

/** Status badge for a rental, overdue taking precedence while the car is out. */
export function rentalBadge(r, now = nowParts()) {
  if (r.status === 'active' && store.isOverdue(r, now)) return badge('Overdue', 'danger');
  return { booked: badge('Booked', 'info'), active: badge('Active', 'info'), returned: badge('Returned', 'success') }[r.status] || badge('Cancelled');
}

/** One rendering of an alert row, shared by the dashboard preview and the alerts page. */
export function alertList(alerts) {
  const when = (a) => {
    if (a.amount !== undefined) return money(a.amount);
    if (a.days === undefined) return a.odometer ? `${a.odometer.toLocaleString('en-US')} km` : '';
    if (a.days < 0) return `late by ${Math.abs(a.days)} days`;
    const day = a.days === 0 ? 'today' : a.days === 1 ? 'tomorrow' : formatDate(a.date);
    return a.time ? `${day} · ${formatTime(a.time)}` : day;
  };
  const tone = (a) => (a.severity === 'danger' ? 'danger' : a.severity === 'warning' ? 'warning' : 'info');
  return html`<ul class="list">${alerts.map((a) => html`
    <li class="alert-row"><a href="#/${a.href}">
      <span class="name">${badge(store.ALERT_LABEL[a.kind], tone(a))}<span class="trunc">${a.label}</span>${a.plate ? plate(a.plate) : ''}</span>
      <span class="right ${a.severity === 'danger' ? 't-red6 strong' : ''}">${when(a)}</span>
    </a></li>`)}</ul>`;
}

export const carName = (c) => (c ? `${c.make} ${c.model}` : '—');
export const carOptionLabel = (c) => `${c.make} ${c.model} — ${c.plate}`;
