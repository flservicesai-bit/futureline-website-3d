import { html, mount, card, plate, linkBtn, query, monthLabel, nowParts } from '../lib.js';
import * as store from '../store.js';

const LABEL_COL = '9rem';
const DAY_MIN_PX = 34;
const LANE_H = 34;
const pad = (n) => String(n).padStart(2, '0');
const TONES = { booked: 'Booked', active: 'Active', tour: 'Tour', overdue: 'Overdue', returned: 'Returned' };

/** Timeline: one row per car, one column per day; overlapping bars stack into lanes. */
export function calendar(el) {
  store.sweepFinishedTours();
  const now = nowParts();
  const today = now.date;
  const q = query();
  const mm = /^(\d{4})-(\d{2})$/.exec(q.m || '');
  const year = mm ? Number(mm[1]) : Number(today.slice(0, 4));
  const month = mm ? Number(mm[2]) : Number(today.slice(5, 7));
  const daysIn = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mStart = `${year}-${pad(month)}-01`, mEnd = `${year}-${pad(month)}-${pad(daysIn)}`;
  const todayIdx = today >= mStart && today <= mEnd ? Number(today.slice(8, 10)) - 1 : null;
  const prev = month === 1 ? `${year - 1}-12` : `${year}-${pad(month - 1)}`;
  const next = month === 12 ? `${year + 1}-01` : `${year}-${pad(month + 1)}`;
  const s = store.db();
  const fleet = s.cars.filter((c) => c.status !== 'retired').sort((a, b) => `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`));
  const days = Array.from({ length: daysIn }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1, i + 1));
    const dow = d.getUTCDay();
    return { n: i + 1, letter: 'SMTWTFS'[dow], weekend: dow === 5 || dow === 6 }; // Oman's weekend: Fri + Sat
  });
  const idx = (ymd) => Number(ymd.slice(8, 10)) - 1;
  const bars = new Map();
  const push = (row, b) => { const l = bars.get(row) || []; l.push(b); bars.set(row, l); };

  for (const r of s.rentals) {
    if (!['booked', 'active', 'returned'].includes(r.status)) continue;
    const overdue = r.status === 'active' && store.isOverdue(r, now);
    const end = r.status === 'returned' ? r.actualReturnDate || r.expectedReturnDate : overdue ? today : r.expectedReturnDate;
    if (r.startDate > mEnd || end < mStart) continue;
    push(r.carId, {
      href: `rentals/${r.id}`, label: store.customerById(r.customerId)?.name ?? '', tone: overdue ? 'overdue' : r.status,
      s: r.startDate < mStart ? 0 : idx(r.startDate), e: end > mEnd ? daysIn - 1 : idx(end), cs: r.startDate < mStart, ce: end > mEnd,
    });
  }
  const NO_CAR = -1;
  if (store.can('guides')) {
    for (const t of s.tours) {
      if (t.status === 'cancelled' || t.startDate > mEnd || t.endDate < mStart) continue;
      push(t.carId ?? NO_CAR, {
        href: `tours/${t.id}`, label: t.destination ? `${t.customerName} — ${t.destination}` : t.customerName, tone: t.status === 'done' ? 'tourDone' : 'tour',
        s: t.startDate < mStart ? 0 : idx(t.startDate), e: t.endDate > mEnd ? daysIn - 1 : idx(t.endDate), cs: t.startDate < mStart, ce: t.endDate > mEnd,
      });
    }
  }
  for (const list of bars.values()) {
    list.sort((a, b) => a.s - b.s || a.e - b.e);
    const ends = [];
    for (const b of list) {
      let lane = ends.findIndex((e) => e < b.s);
      if (lane === -1) { lane = ends.length; ends.push(b.e); } else ends[lane] = b.e;
      b.lane = lane;
    }
  }
  const rowsData = [
    ...fleet.map((c) => ({ label: html`<a href="#/cars/${c.id}">${c.make} ${c.model}</a>${plate(c.plate)}`, bars: bars.get(c.id) || [] })),
    ...(bars.get(NO_CAR)?.length ? [{ label: html`<span class="small strong muted">Tours without a car</span>`, bars: bars.get(NO_CAR) }] : []),
  ];
  const stripes = html`<div class="cal-stripes">${days.map((d, i) => html`<span class="${d.weekend ? 'we' : ''} ${i === todayIdx ? 'now' : ''}"></span>`)}</div>`;
  const cols = `grid-template-columns:${LABEL_COL} repeat(${daysIn}, minmax(0, 1fr))`;

  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Calendar</h1>${linkBtn('rentals/new', '+ New rental')}</div>
    ${card(html`
      <div class="cal-bar">
        <div class="cal-nav">
          <a href="#/calendar?m=${prev}" aria-label="Previous month">‹</a>
          <span class="month">${monthLabel(`${year}-${pad(month)}`)}</span>
          <a href="#/calendar?m=${next}" aria-label="Next month">›</a>
          <a class="today" href="#/calendar">Today</a>
        </div>
        <div class="cal-legend">${Object.entries(TONES).map(([k, l]) => html`<span><i class="tone-${k}"></i>${l}</span>`)}</div>
      </div>
      <div class="cal-scroll"><div style="min-width:calc(${LABEL_COL} + ${daysIn * DAY_MIN_PX}px)">
        <div class="cal-grid cal-head" style="${cols}">
          <div class="cal-corner"></div>
          ${days.map((d, i) => html`<div class="cal-day ${d.weekend ? 'we' : ''} ${i === todayIdx ? 'now' : ''}"><b>${d.n}</b><small>${d.letter}</small></div>`)}
        </div>
        ${rowsData.map((row) => {
          const lanes = Math.max(1, ...row.bars.map((b) => b.lane + 1));
          return html`<div class="cal-grid cal-row" style="grid-template-columns:${LABEL_COL} 1fr">
            <div class="cal-label">${row.label}</div>
            <div class="cal-track" style="height:${lanes * LANE_H + 12}px">
              ${stripes}
              ${todayIdx !== null ? html`<span class="cal-today" style="left:${((todayIdx + 0.5) / daysIn) * 100}%"></span>` : ''}
              ${row.bars.map((b) => html`<a class="cal-bar-item tone-${b.tone} ${b.cs ? 'cs' : ''} ${b.ce ? 'ce' : ''}" href="#/${b.href}" title="${b.label}"
                style="left:${(b.s / daysIn) * 100}%;width:${((b.e - b.s + 1) / daysIn) * 100}%;top:${b.lane * LANE_H + 6}px;height:${LANE_H - 6}px"><span>${b.label}</span></a>`)}
            </div></div>`;
        })}
      </div></div>`)}
  </div>`);
}
