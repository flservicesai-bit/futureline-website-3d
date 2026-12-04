import {
  html, mount, card, cardHeader, stat, badge, plate, empty, table, linkBtn, field, options, detail,
  money, toRials, toBaisa, formatDate, todayStr, go, rerender, attempt, confirmDialog, formData, METHODS, METHOD_LABEL,
} from '../lib.js';
import * as store from '../store.js';
import { docTools } from './rentals.js';

function tourBadge(x, today = todayStr()) {
  if (x.status === 'cancelled') return badge('Cancelled');
  if (x.status === 'done') return badge('Finished', 'success');
  return x.startDate <= today ? badge('On tour', 'info') : badge('Booked', 'info');
}
const HEADERS = ['Customer name', 'Tour guide', 'Car', 'Duration', 'Car fee', 'Tour guide fee', 'Status'];
const rows = (list) => list.map((x) => {
  const car = x.carId ? store.carById(x.carId) : null;
  return html`<tr data-href="tours/${x.id}">
    <td class="lead"><a href="#/tours/${x.id}">${x.customerName}</a>${x.destination ? html`<span class="sub">${x.destination}</span>` : ''}</td>
    <td class="dark nowrap">${store.guideById(x.guideId)?.name ?? '—'}</td>
    <td class="nowrap">${car ? html`<span style="display:inline-flex;gap:8px;align-items:center">${car.make} ${car.model} ${plate(car.plate)}</span>` : html`<span class="muted">— no company car —</span>`}</td>
    <td class="nowrap">${formatDate(x.startDate)} → ${formatDate(x.endDate)}</td>
    <td class="nowrap">${money(x.carFee)}</td><td class="nowrap">${money(x.tourFee)}</td><td>${tourBadge(x)}</td></tr>`;
});

export function list(el) {
  store.sweepFinishedTours();
  const today = todayStr();
  const all = [...store.db().tours].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const upcoming = all.filter((x) => x.status === 'planned' && x.endDate >= today);
  const past = all.filter((x) => x.status !== 'planned' || x.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
  const tf = store.tourFinance();
  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Tours</h1><div class="actions">${linkBtn('guides', 'Manage tour guides', 'secondary')}${linkBtn('tours/new', '+ New tour')}</div></div>
    <div class="g3">
      ${stat('Upcoming tours', upcoming.length)}
      ${stat('Owed to tour guides', money(Math.max(0, tf.owedToGuides)), tf.owedToGuides > 0 ? 'warning' : 'success')}
      ${stat('Car fee (office revenue) — Month', money(tf.carFeesIn(today.slice(0, 7))))}
    </div>
    ${card(html`${cardHeader('Upcoming tours')}${upcoming.length ? table(HEADERS, rows(upcoming)) : empty('No tours yet.')}`)}
    ${card(html`${cardHeader('Past tours')}${past.length ? table(HEADERS, rows(past)) : empty('No tours yet.')}`)}
  </div>`);
}

export { tourDetail as detail };
function tourDetail(el, id) {
  const x = store.tourById(id);
  if (!x) return go('tours');
  const today = todayStr();
  const guide = store.guideById(x.guideId);
  const car = x.carId ? store.carById(x.carId) : null;
  const paid = store.db().payouts.filter((p) => p.tourId === x.id).reduce((a, p) => a + p.amount, 0);
  mount(el, html`<div class="wrap">
    <div class="page-head" style="align-items:flex-start">
      <div><a class="back" href="#/tours">← Tours</a><h1 style="margin-top:4px">${x.customerName}</h1>
        <div class="page-sub">${guide ? html`<a href="#/guides/${guide.id}">${guide.name}</a>` : ''}
          ${car ? html`<span>·</span>${store.can('cars') ? html`<a href="#/cars/${car.id}">${car.make} ${car.model} ${plate(car.plate)}</a>` : html`<span style="display:inline-flex;gap:8px;align-items:center">${car.make} ${car.model} ${plate(car.plate)}</span>`}` : ''}
          ${tourBadge(x, today)}</div></div>
      <div class="actions">
        ${x.status === 'planned' ? html`<button class="btn btn-primary" data-status="done">Close tour</button>` : ''}
        ${x.status !== 'planned' && x.endDate >= today ? html`<button class="btn btn-secondary" data-status="planned">Reopen tour</button>` : ''}
        ${linkBtn(`tours/${x.id}/edit`, 'Edit', 'secondary')}
        ${x.status === 'planned' ? html`<button class="btn-text-danger" id="cancel">Cancel tour</button>` : ''}
        ${store.isOwner() ? html`<button class="btn-text-danger" id="del">Delete</button>` : ''}
      </div>
    </div>
    <div class="alert-box" id="err" hidden></div>
    ${x.status === 'planned' ? html`<p class="muted">Closing the tour makes the car available to book straight away.</p>` : ''}
    <div class="g4">
      ${stat('Tour total', money(x.carFee + x.tourFee + x.otherFee))}
      ${stat('Car fee (office revenue)', money(x.carFee), 'success')}
      ${stat('Tour guide fee', money(x.tourFee), x.status === 'cancelled' ? 'default' : 'warning')}
      ${stat('Collected from customer', money(x.collected))}
    </div>
    <div class="card pad"><dl class="dl">
      ${detail('Start date', formatDate(x.startDate))}${detail('End date', formatDate(x.endDate))}${detail('Destination', x.destination || '—')}${detail('Other expenses', money(x.otherFee))}
      ${detail('Tour guide', guide?.name ?? '—')}${detail('Car', car ? `${car.make} ${car.model}` : '— no company car —')}${detail('Payouts to tour guide', money(paid))}${detail('Notes', x.otherNote || '—')}
    </dl></div>
  </div>`);
  const err = el.querySelector('#err');
  el.querySelectorAll('[data-status]').forEach((b) => b.addEventListener('click', () => { if (attempt(() => store.setTourStatus(x.id, b.dataset.status), err)) rerender(); }));
  el.querySelector('#cancel')?.addEventListener('click', async () => {
    if (await confirmDialog('Cancel this tour? The car becomes available and the guide fee stops counting towards what you owe.', { title: 'Cancel tour?', ok: 'Cancel tour' })) { store.setTourStatus(x.id, 'cancelled'); rerender(); }
  });
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (await confirmDialog('Delete this tour? This cannot be undone.')) { store.deleteTour(x.id); go('tours'); }
  });
}

export function form(el, id) {
  const x = id ? store.tourById(id) : null;
  if (id && !x) return go('tours');
  const s = store.db();
  const guides = s.guides.filter((g) => g.active || g.id === x?.guideId);
  const cars = s.cars.filter((c) => c.status === 'active' || c.id === x?.carId);
  const today = todayStr();
  const v = (k, d = '') => x?.[k] ?? d;
  const m = (k) => (x ? toRials(x[k]) : '');
  mount(el, html`<div class="wrap">
    <div><a class="back" href="#/${x ? `tours/${x.id}` : 'tours'}">← ${x ? x.customerName : 'Tours'}</a><h1 style="margin-top:4px;font-size:24px">${x ? 'Edit tour' : 'New tour'}</h1></div>
    ${guides.length === 0 ? html`<div class="note-box">Add a tour guide first. ${linkBtn('guides', 'Manage tour guides', 'secondary')}</div>` : ''}
    <form id="f" class="form-col" novalidate>
      <div class="alert-box" id="clash" hidden></div>
      <div class="form-grid">
        ${field('Customer name', html`<input class="input" name="customerName" value="${v('customerName')}" required>`, { required: true })}
        ${field('Destination', html`<input class="input" name="destination" value="${v('destination')}">`)}
        ${field('Tour guide', html`<select class="input" name="guideId" required>${options(guides.map((g) => [g.id, g.name]), v('guideId', guides[0]?.id))}</select>`, { required: true })}
        ${field('Car', html`<select class="input" name="carId"><option value="">— no company car —</option>${options(cars.map((c) => [c.id, `${c.make} ${c.model} — ${c.plate}`]), v('carId', ''))}</select>`)}
        ${field('Start date', html`<input class="input" type="date" name="startDate" value="${v('startDate', today)}" required>`, { required: true })}
        ${field('End date', html`<input class="input" type="date" name="endDate" value="${v('endDate', today)}" required>`, { required: true })}
      </div>
      <div class="card pad"><div class="form-grid">
        ${field('Car fee (office revenue) (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="carFee" value="${m('carFee')}">`)}
        ${field('Tour guide fee (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="tourFee" value="${m('tourFee')}">`)}
        ${field('Other expenses (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="otherFee" value="${m('otherFee')}">`)}
        ${field('Expenses note', html`<input class="input" name="otherNote" value="${v('otherNote')}">`)}
        ${field('Collected from customer (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="collected" value="${m('collected')}"><span class="hint" id="total"></span>`)}
      </div></div>
      <div class="alert-box" id="err" hidden></div>
      <div><button class="btn btn-primary" type="submit" id="save" ${guides.length ? '' : 'disabled'}>Save</button></div>
    </form></div>`);
  const f = el.querySelector('#f');
  let collectedTouched = !!x;
  const recalc = () => {
    const t = ['carFee', 'tourFee', 'otherFee'].reduce((a, k) => a + (toBaisa(f.elements[k].value) || 0), 0);
    el.querySelector('#total').textContent = `Tour total: ${money(t)}`;
    if (!collectedTouched) f.elements.collected.value = t ? toRials(t) : '';
    const carId = f.elements.carId.value, s1 = f.elements.startDate.value, e1 = f.elements.endDate.value;
    const clash = carId && s1 && e1 && e1 >= s1 && (!x || x.status === 'planned') ? store.findClash(carId, { start: s1, end: e1 }, { excludeTour: x?.id }) : null;
    const ce = el.querySelector('#clash');
    ce.hidden = !clash;
    if (clash) ce.textContent = `This car is not available for these dates — ${clash.kind === 'tour' ? 'Tour' : 'Rental'} ${formatDate(clash.start)} → ${formatDate(clash.end)}`;
    el.querySelector('#save').disabled = !!clash || !guides.length;
  };
  f.elements.collected.addEventListener('input', () => { collectedTouched = true; });
  f.addEventListener('input', recalc); f.addEventListener('change', recalc); recalc();
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(f);
    if (attempt(() => (x ? store.updateTour(x.id, d) : store.createTour(d)), el.querySelector('#err'))) go('tours');
  });
}

export function guides(el) {
  const all = [...store.db().guides].sort((a, b) => a.name.localeCompare(b.name));
  mount(el, html`<div class="wrap">
    <div class="page-head"><div><a class="back" href="#/tours">← Tours</a><h1 style="margin-top:4px">Tour guides</h1></div></div>
    <div class="card">
      ${cardHeader('Tour guides')}
      <div class="disclosure" id="disc"><button class="btn btn-secondary" id="open">+ New tour guide</button></div>
      ${all.length === 0 ? empty('No tour guides yet.') : table(['Tour guide name', 'Phone number', 'Owed to this tour guide', ''], all.map((g) => {
        const owed = store.guideOwed(g.id);
        return html`<tr data-href="guides/${g.id}"><td class="lead"><a href="#/guides/${g.id}">${g.name}</a></td><td class="nowrap" dir="ltr" style="text-align:left">${g.phone}</td>
          <td class="nowrap ${owed > 0 ? 't-or strong' : ''}">${money(Math.max(0, owed))}</td><td>${g.active ? '' : badge('Inactive')}</td></tr>`;
      }))}
    </div></div>`);
  el.querySelector('#open').addEventListener('click', () => {
    const disc = el.querySelector('#disc');
    disc.classList.add('open');
    mount(disc, html`<form class="form-row" id="gf" novalidate>
      ${field('Tour guide name', html`<input class="input" name="name" required>`, { required: true })}
      ${field('Phone number', html`<input class="input" name="phone" dir="ltr" required>`, { required: true })}
      ${field('Licence number', html`<input class="input" name="licenseNumber">`)}
      ${field('Notes', html`<input class="input" name="notes">`, { cls: 'span-2' })}
      <button class="btn btn-primary" type="submit">Save</button></form>
      <div class="alert-box" id="gerr" hidden style="margin-top:10px"></div>
      <button type="button" class="link-quiet small" style="margin-top:12px" id="close">Cancel</button>`);
    disc.querySelector('#close').addEventListener('click', rerender);
    disc.querySelector('#gf').addEventListener('submit', (e) => { e.preventDefault(); if (attempt(() => store.createGuide(formData(e.target)), disc.querySelector('#gerr'))) rerender(); });
    disc.querySelector('input').focus();
  });
}

export function guide(el, id) {
  const g = store.guideById(id);
  if (!g) return go('guides');
  const s = store.db();
  const tours = s.tours.filter((x) => x.guideId === g.id).sort((a, b) => b.startDate.localeCompare(a.startDate));
  const payouts = s.payouts.filter((p) => p.guideId === g.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const earned = tours.filter((x) => x.status !== 'cancelled').reduce((a, x) => a + x.tourFee, 0);
  const paid = payouts.reduce((a, p) => a + p.amount, 0);
  const owed = earned - paid;
  mount(el, html`<div class="wrap">
    <div class="page-head"><div><a class="back" href="#/guides">← Tour guides</a><h1 style="margin-top:4px">${g.name}</h1>
      <div class="page-sub"><span dir="ltr">${g.phone}</span>${g.licenseNumber ? html`<span>·</span><span>${g.licenseNumber}</span>` : ''}${g.active ? '' : badge('Inactive')}</div></div></div>
    <div class="g3">
      ${stat('Tour guide fee', money(earned))}
      ${stat('Payouts to tour guide', money(paid), 'success')}
      ${stat('Owed to this tour guide', money(Math.max(0, owed)), owed > 0 ? 'warning' : 'success')}
    </div>
    <div class="card">
      ${cardHeader('Payouts to tour guide')}
      <div class="disclosure" id="disc"><button class="btn btn-secondary" id="open">+ Record payout</button></div>
      ${payouts.length === 0 ? empty('—') : table(['Date', 'Amount', 'Tour', 'Notes', ''], payouts.map((p) => {
        const t = p.tourId ? store.tourById(p.tourId) : null;
        return html`<tr><td class="nowrap">${formatDate(p.date)}</td><td class="nowrap strong" style="color:var(--z800)">${money(p.amount)} <span class="small muted" style="font-weight:400">${METHOD_LABEL[p.method]}</span></td>
          <td>${t ? html`<a class="link-quiet" href="#/tours/${t.id}">${t.customerName}</a>` : '—'}</td><td>${p.note || '—'}</td>
          <td class="end"><a class="link-gold" href="#/guides/${g.id}/voucher/${p.id}">Print</a>${store.isOwner() ? html` <button class="link-danger" data-del="${p.id}">Delete</button>` : ''}</td></tr>`;
      }))}
    </div>
    ${card(html`${cardHeader('Tours')}${tours.length ? table(['Customer name', 'Duration', 'Tour guide fee', 'Status'], tours.map((x) => html`<tr data-href="tours/${x.id}">
      <td class="lead"><a href="#/tours/${x.id}">${x.customerName}</a>${x.destination ? html`<span class="sub">${x.destination}</span>` : ''}</td>
      <td class="nowrap">${formatDate(x.startDate)} → ${formatDate(x.endDate)}</td><td class="nowrap">${money(x.tourFee)}</td><td>${tourBadge(x)}</td></tr>`)) : empty('No tours yet.')}`)}
  </div>`);
  el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (await confirmDialog('Are you sure you want to delete this payout?')) { store.deletePayout(b.dataset.del); rerender(); }
  }));
  el.querySelector('#open').addEventListener('click', () => {
    const disc = el.querySelector('#disc');
    disc.classList.add('open');
    mount(disc, html`<form class="form-row" id="pf" novalidate>
      ${field('Amount (OMR)', html`<input class="input" type="number" min="0.001" step="0.001" name="amount" value="${owed > 0 ? toRials(owed) : ''}" required>`, { required: true })}
      ${field('Date', html`<input class="input" type="date" name="date" value="${todayStr()}" required>`, { required: true })}
      ${field('Payment method', html`<select class="input" name="method">${options(METHODS, 'cash')}</select>`)}
      ${field('Tour', html`<select class="input" name="tourId"><option value="">—</option>${options(tours.filter((x) => x.status !== 'cancelled').map((x) => [x.id, `${x.customerName} · ${formatDate(x.startDate)}`]), '')}</select>`)}
      ${field('Notes', html`<input class="input" name="note">`)}
      <button class="btn btn-primary" type="submit">Save</button></form>
      <div class="alert-box" id="perr" hidden style="margin-top:10px"></div>
      <button type="button" class="link-quiet small" style="margin-top:12px" id="close">Cancel</button>`);
    disc.querySelector('#close').addEventListener('click', rerender);
    disc.querySelector('#pf').addEventListener('submit', (e) => { e.preventDefault(); if (attempt(() => store.addPayout(g.id, formData(e.target)), disc.querySelector('#perr'))) rerender(); });
  });
}

/** Printable payment voucher (disbursement) for a guide payout. */
export function voucher(el, guideId, payoutId) {
  const g = store.guideById(guideId);
  const p = store.db().payouts.find((x) => x.id === Number(payoutId) && x.guideId === Number(guideId));
  if (!g || !p) return go('guides');
  const st = store.settings();
  const s = store.db();
  const earned = s.tours.filter((x) => x.guideId === g.id && x.status !== 'cancelled').reduce((a, x) => a + x.tourFee, 0);
  const paidToDate = s.payouts.filter((x) => x.guideId === g.id && x.id <= p.id).reduce((a, x) => a + x.amount, 0);
  const t = p.tourId ? store.tourById(p.tourId) : null;
  const row = (l, v) => html`<div class="doc-row"><span>${l}</span><span>${v}</span></div>`;
  mount(el, html`<div class="doc narrow">
    ${docTools(`guides/${g.id}`, g.name)}
    <header class="doc-head"><h1>${st.businessName}</h1>${st.businessPhone ? html`<div class="small" dir="ltr" style="margin-top:4px">${st.businessPhone}</div>` : ''}${st.businessAddress ? html`<div class="small">${st.businessAddress}</div>` : ''}
      <h2>Payment voucher</h2><div class="meta"><span>Voucher No.: ${p.id}</span><span>Date: ${formatDate(p.date)}</span></div></header>
    <div class="amount-box"><small>Amount paid out</small><div>${money(p.amount)}</div></div>
    <section>${row('Paid to', g.name)}${row('Phone', g.phone)}${t ? row('Tour', `${t.customerName}${t.destination ? ` — ${t.destination}` : ''}`) : ''}${row('Payment method', METHOD_LABEL[p.method])}${p.note ? row('Notes', p.note) : ''}</section>
    <section class="doc-sec"><h3>Tour guide account after this payout</h3>${row('Tour guide fee', money(earned))}${row('Paid', money(paidToDate))}${row('Owed to this tour guide', money(Math.max(0, earned - paidToDate)))}</section>
    <section class="doc-sign"><div>Issued by</div><div>Receiver signature</div></section>
  </div>`);
}
