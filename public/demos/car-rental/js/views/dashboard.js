import { html, mount, card, cardHeader, badge, plate, empty, linkBtn, money, formatDate, formatDateTime, todayStr, nowParts, daysBetween, sparkline } from '../lib.js';
import * as store from '../store.js';
import { alertList } from './common.js';

const PREVIEW = 4;

/** Dashboard order (from the design system): money row → operational cards → fleet status → alerts. */
export function dashboard(el) {
  const s = store.db();
  const today = todayStr();
  const now = nowParts();
  const rentals = store.rentalsWithJoins();
  const active = rentals.filter((r) => r.status === 'active');
  const overdue = active.filter((r) => store.isOverdue(r, now));
  const busy = store.fleetOccupancy();
  const inService = s.cars.filter((c) => c.status === 'active');
  const rented = inService.filter((c) => busy.get(c.id)?.kind === 'rented');
  const onTour = inService.filter((c) => busy.get(c.id)?.kind === 'tour');
  const available = inService.filter((c) => !busy.has(c.id));
  const maint = s.cars.filter((c) => c.status === 'maintenance');
  const tf = store.tourFinance();
  const upcomingTours = tf.live.filter((x) => x.status === 'planned' && x.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  // A future booking's unpaid total is not a debt yet.
  const owing = rentals.filter((r) => r.status !== 'cancelled' && r.status !== 'booked' && r.balance > 0);
  const alerts = store.visibleAlerts();

  const cashIn = s.payments.filter((p) => p.type === 'rent' || p.type === 'other');
  const months = [];
  const [y, m] = today.split('-').map(Number);
  for (let i = 5; i >= 0; i--) { const d = new Date(Date.UTC(y, m - 1 - i, 1)); months.push(d.toISOString().slice(0, 7)); }
  const series = months.map((mo) => cashIn.filter((p) => p.date.startsWith(mo)).reduce((a, p) => a + p.amount, 0) + tf.collectedIn(mo));
  const cashThisMonth = series[series.length - 1];
  const depositsHeld = rentals.filter((r) => r.status !== 'cancelled').reduce((a, r) => a + r.depositHeld, 0);
  const outstanding = owing.reduce((a, r) => a + r.balance, 0);

  const segs = [
    { n: rented.length, label: 'Rented out', cls: 'bg-accent' },
    { n: onTour.length, label: 'On tour', cls: 'bg-band' },
    { n: available.length, label: 'Available', cls: 'bg-em' },
    { n: maint.length, label: 'In maintenance', cls: 'bg-or' },
  ].filter((x) => x.n > 0);
  const fleetTotal = segs.reduce((a, x) => a + x.n, 0);

  const moneyRow = store.can('money') ? html`
    <div class="bento">
      <div class="card pad-5">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div><div class="stat-label">Collected this month</div><div class="big-num">${money(cashThisMonth)}</div></div>
          <span class="small muted nowrap">Last 6 months</span>
        </div>
        ${sparkline(series)}
      </div>
      <div class="card kpi-side tone-${outstanding > 0 ? 'warning' : 'default'}"><span class="stat-bar"></span>
        <div class="stat-label">Outstanding balances</div>
        <div class="mid-num ${outstanding > 0 ? 't-or' : ''}">${money(outstanding)}</div>
        <div class="kpi-foot">Deposits held: <b>${money(depositsHeld)}</b></div>
        ${tf.owedToGuides > 0 ? html`<div class="kpi-foot" style="margin-top:4px">Owed to tour guides: <b class="t-or">${money(tf.owedToGuides)}</b></div>` : ''}
      </div>
      <div class="card kpi-side tone-${overdue.length ? 'danger' : 'success'}"><span class="stat-bar"></span>
        <div class="stat-label">Overdue</div>
        <div class="big-num ${overdue.length ? 't-red' : ''}">${overdue.length}</div>
        <div class="kpi-foot">Cars out: <b>${active.length}</b></div>
      </div>
    </div>` : '';

  const activeCard = store.can('rentals') ? card(html`${cardHeader('Active rentals')}
    ${active.length === 0 ? empty('No active rentals') : html`<ul class="list">${active.map((r) => {
      const late = store.isOverdue(r, now);
      const lateDays = daysBetween(r.expectedReturnDate, today);
      return html`<li><a href="#/rentals/${r.id}">
        <div><div class="name">${r.car.make} ${r.car.model} ${plate(r.car.plate)}</div><div class="who">${r.customer.name}</div></div>
        <div class="right">
          ${late ? badge(lateDays > 0 ? `Overdue by ${lateDays} days` : 'Overdue', 'danger') : html`<div>Due back: ${formatDateTime(r.expectedReturnDate, r.expectedReturnTime)}</div>`}
          ${r.balance > 0 ? html`<div class="t-or strong" style="margin-top:2px">Balance: ${money(r.balance)}</div>` : ''}
        </div></a></li>`;
    })}</ul>`}`) : '';

  const toursCard = store.can('guides') && upcomingTours.length ? card(html`${cardHeader('Upcoming tours')}
    <ul class="list">${upcomingTours.slice(0, 6).map((x) => html`<li><a href="#/tours/${x.id}">
      <span style="min-width:0"><span class="name trunc" style="font-weight:400;color:var(--z700)">${x.customerName}</span>${x.destination ? html`<span class="who trunc" style="display:block">${x.destination}</span>` : ''}</span>
      <span class="right">${x.startDate <= today ? badge('On tour', 'info') : formatDate(x.startDate)}</span></a></li>`)}</ul>`) : '';

  const owesCard = store.can('money') ? card(html`${cardHeader('Who owes money')}
    ${owing.length === 0 ? empty('—') : html`<ul class="list">${owing.slice(0, 8).map((r) => {
      const inner = html`<span class="name" style="font-weight:400;color:var(--z700)">${r.customer.name}</span><span class="t-or strong">${money(r.balance)}</span>`;
      return html`<li>${store.can('rentals') ? html`<a href="#/rentals/${r.id}">${inner}</a>` : html`<div class="row">${inner}</div>`}</li>`;
    })}</ul>`}`) : '';

  const availCard = store.can('cars') ? card(html`${cardHeader('Available cars')}
    ${available.length === 0 ? empty('—') : html`<ul class="list">${available.map((c) => html`<li><a href="#/cars/${c.id}">
      <span class="name" style="font-weight:400;color:var(--z700)">${c.make} ${c.model} ${plate(c.plate)}</span>
      <span class="right">${c.dailyRate > 0 ? `${money(c.dailyRate)} / day` : ''}</span></a></li>`)}</ul>`}`) : '';

  const fleetCard = store.can('cars') && fleetTotal > 0 ? html`<div class="card pad-5">
    <div style="display:flex;justify-content:space-between;margin-bottom:12px"><span class="strong" style="font-family:var(--display);font-size:14px;color:var(--z800)">Fleet status</span><span class="small muted">${fleetTotal} Cars</span></div>
    <div class="fleet-bar">${segs.map((x) => html`<span class="${x.cls}" style="width:${(x.n / fleetTotal) * 100}%"></span>`)}</div>
    <div class="legend">${segs.map((x) => html`<span><i class="${x.cls}"></i>${x.label} · <b>${x.n}</b></span>`)}</div>
  </div>` : '';

  const alertsCard = alerts.length ? card(html`${cardHeader('Alerts', alerts.length > PREVIEW ? html`<a href="#/alerts">View all (${alerts.length})</a>` : '')}${alertList(alerts.slice(0, PREVIEW))}`) : '';

  mount(el, html`<div class="wrap">
    <div class="page-head">
      <div><h1 class="big">Dashboard</h1><p class="page-sub">${formatDate(today)}</p></div>
      ${store.can('rentals') ? linkBtn('rentals/new', '+ New rental') : ''}
    </div>
    ${moneyRow}
    <div class="g2">
      ${activeCard || ''}
      <div class="col">${toursCard}${owesCard}${availCard}</div>
    </div>
    ${fleetCard}
    ${alertsCard}
  </div>`);
}

/** Alerts span sections, so the gate is applied per row (visibleAlerts), never per page. */
export function alertsPage(el) {
  const alerts = store.visibleAlerts();
  const groups = [['Needs attention now', 'danger'], ['Coming up', 'warning'], ['Worth knowing', 'info']];
  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Alerts</h1></div>
    <div class="note-box">Alerts are worked out from the records (overdue cars, bookings starting, expiring registration, insurance and licences, service due, money owed to guides) and disappear on their own once fixed. The real system also sends a daily push summary to staff phones.</div>
    ${alerts.length === 0 ? card(empty('Nothing needs attention — everything is in order')) : groups.map(([title, sev]) => {
      const rows = alerts.filter((a) => a.severity === sev);
      return rows.length ? card(html`${cardHeader(`${title} (${rows.length})`)}${alertList(rows)}`) : '';
    })}
  </div>`);
}

