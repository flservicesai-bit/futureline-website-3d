import {
  html, mount, card, cardHeader, stat, badge, plate, empty, table, linkBtn, field, options, detail as dItem,
  money, toBaisa, toRials, km, formatDate, formatDateTime, todayStr, nowTimeStr, nowParts, daysBetween, rentalDays,
  query, go, rerender, attempt, confirmDialog, formData, icon, FUEL, METHODS, METHOD_LABEL, PAY_TYPE_LABEL,
} from '../lib.js';
import * as store from '../store.js';
import { rentalBadge, carOptionLabel } from './common.js';

const HEADERS = ['Car', 'Customer', 'Duration', 'Total', 'Balance due', 'Status'];
function rows(list, now) {
  return list.map((r) => html`<tr data-href="rentals/${r.id}">
    <td class="lead"><a href="#/rentals/${r.id}">${r.car.make} ${r.car.model} ${plate(r.car.plate)}</a></td>
    <td class="dark">${r.customer.name}</td>
    <td class="nowrap">${formatDate(r.startDate)} → ${r.actualReturnDate ? formatDateTime(r.actualReturnDate, r.actualReturnTime) : formatDateTime(r.expectedReturnDate, r.expectedReturnTime)}</td>
    <td class="nowrap">${money(r.agreedTotal)}</td>
    <td class="nowrap">${r.balance > 0 ? html`<span class="t-or strong">${money(r.balance)}</span>` : html`<span class="t-em6">Settled</span>`}</td>
    <td>${rentalBadge(r, now)}</td></tr>`);
}

export function list(el) {
  const all = store.rentalsWithJoins();
  const now = nowParts();
  const active = all.filter((r) => r.status === 'active');
  const booked = all.filter((r) => r.status === 'booked').sort((a, b) => a.startDate.localeCompare(b.startDate));
  const history = all.filter((r) => r.status !== 'active' && r.status !== 'booked');
  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Rentals</h1>${linkBtn('rentals/new', '+ New rental')}</div>
    ${booked.length ? card(html`${cardHeader('Upcoming bookings')}${table(HEADERS, rows(booked, now))}`) : ''}
    ${card(html`${cardHeader('Active')}${active.length ? table(HEADERS, rows(active, now)) : empty('No active rentals')}`)}
    ${card(html`${cardHeader('History')}${history.length ? table(HEADERS, rows(history, now)) : empty('No rentals yet.')}`)}
  </div>`);
}

const dateTime = (dName, dVal, tName, tVal, tLabel, extra = '') => html`<div class="dt-row">
  <input class="input" type="date" name="${dName}" value="${dVal}" required ${extra}>
  <input class="input" type="time" name="${tName}" value="${tVal}" aria-label="${tLabel}"></div>`;

/* ---------- new rental: live total, payment at handover, clash warning while typing ---------- */
export function newRental(el) {
  const s = store.db();
  const q = query();
  const busy = store.fleetOccupancy();
  const cars = s.cars.filter((c) => c.status === 'active');
  const customers = [...s.customers].sort((a, b) => a.name.localeCompare(b.name));
  const firstCar = cars.find((c) => c.id === Number(q.carId)) || cars.find((c) => !busy.has(c.id)) || cars[0];
  const now = nowTimeStr();
  const carLabel = (c) => {
    const b = busy.get(c.id);
    return carOptionLabel(c) + (!b ? '' : b.kind === 'tour' ? ' (On tour)' : ' (out now)');
  };

  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>New rental</h1></div>
    <form class="form-col" id="f" novalidate>
      <div class="alert-box" id="clash" hidden></div>
      <div class="form-grid">
        ${field('Car', html`<select class="input" name="carId" required>${options(cars.map((c) => [c.id, carLabel(c)]), firstCar?.id)}</select>`, { required: true })}
        ${field('Customer', html`<div style="display:flex;gap:8px"><select class="input" name="customerId" required style="flex:1;min-width:0">
            <option value="" disabled ${q.customerId ? '' : 'selected'}>—</option>
            ${options(customers.map((c) => [c.id, c.flagged ? `⚠ ${c.name}` : c.name]), q.customerId)}</select>
            ${store.can('customers') ? html`<a class="btn btn-secondary" href="#/customers/new?returnTo=rentals/new" title="Add customer" aria-label="Add customer" style="padding:8px 14px">+</a>` : ''}</div>`, { required: true })}
        ${field('Start date', dateTime('startDate', todayStr(), 'startTime', now, 'Pickup time'), { required: true })}
        ${field('Expected return', dateTime('expectedReturnDate', '', 'expectedReturnTime', now, 'Due back time', `min="${todayStr()}"`), { required: true })}
        ${field('Daily rate (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="dailyRate" value="${firstCar ? toRials(firstCar.dailyRate) : ''}" required>`, { required: true })}
        ${field('Agreed total (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="agreedTotal" required><span class="hint" id="calc"></span>`, { required: true })}
      </div>
      <div class="alert-box" id="flagged" hidden>This customer is blacklisted</div>
      <div class="card pad">
        <h2 class="sec-title">Payment at handover</h2>
        <div class="radios" id="modes">
          ${[['full', 'Paid in full'], ['partial', 'Partial payment'], ['later', 'Pay at return']].map(([v, l]) => html`
            <label class="radio ${v === 'full' ? 'on' : ''}"><input type="radio" name="payMode" value="${v}" ${v === 'full' ? 'checked' : ''}><span>${l}</span>${v === 'full' ? html`<b class="mono" id="full-amt"></b>` : ''}</label>`)}
        </div>
        <div id="partial-wrap" hidden style="margin-top:12px">${field('Paid now (OMR)', html`<input class="input" type="number" min="0.001" step="0.001" name="partial">`, { required: true })}</div>
        <div class="form-grid" style="margin-top:12px">
          ${field('Payment method', html`<select class="input" name="paymentMethod">${options(METHODS, 'cash')}</select>`)}
          ${field('Deposit (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="depositAmount" value="0.000">`)}
        </div>
        <dl class="sum" id="sum"></dl>
      </div>
      <div class="form-grid">
        ${field('Odometer out', html`<input class="input" type="number" min="0" name="odometerOut" value="${firstCar?.odometer ?? ''}">`)}
        ${field('Fuel level out', html`<select class="input" name="fuelOut">${options(FUEL, 'full')}</select>`)}
      </div>
      ${field('Condition notes (checkout)', html`<textarea class="input" name="conditionOutNotes" rows="3"></textarea>`)}
      <div class="alert-box" id="err" hidden></div>
      <div><button class="btn btn-primary" type="submit" id="save" ${cars.length ? '' : 'disabled'}>Save</button></div>
      <p class="small muted">A rental starting today goes straight out (Active). One starting later is saved as a Booking and handed over from its page.</p>
    </form>
  </div>`);

  const f = el.querySelector('#f');
  const $ = (n) => f.elements[n];
  let totalTouched = false;

  function recalc() {
    const car = cars.find((c) => c.id === Number($('carId').value));
    const start = $('startDate').value, end = $('expectedReturnDate').value;
    const days = start && end && end >= start ? rentalDays(start, end) : 0;
    const rate = toBaisa($('dailyRate').value) || 0;
    if (!totalTouched) $('agreedTotal').value = days > 0 ? toRials(days * rate) : '';
    el.querySelector('#calc').textContent = days > 0 ? `${days} ${days === 1 ? 'day' : 'days'} × ${money(rate)} = ${money(days * rate)}` : '';
    const total = toBaisa($('agreedTotal').value) || 0;
    const mode = f.querySelector('[name=payMode]:checked').value;
    const paid = mode === 'full' ? total : mode === 'partial' ? toBaisa($('partial').value) || 0 : 0;
    const bal = total - paid;
    el.querySelector('#full-amt').textContent = $('agreedTotal').value !== '' ? money(total) : '';
    el.querySelector('#partial-wrap').hidden = mode !== 'partial';
    f.querySelectorAll('.radio').forEach((r) => r.classList.toggle('on', r.querySelector('input').checked));
    mount(el.querySelector('#sum'), html`
      <div><dt>Agreed total</dt><dd>${money(total)}</dd></div>
      <div><dt>Paid now</dt><dd class="t-em">${money(paid)}</dd></div>
      <div><dt>Balance due</dt><dd class="b ${bal > 0 ? 't-or' : 't-em'}">${money(bal)}</dd></div>
      <div><dt>Deposit held</dt><dd>${money(toBaisa($('depositAmount').value) || 0)}</dd></div>`);
    // Same overlap rule the store enforces, shown while the dates are typed.
    const clashEl = el.querySelector('#clash');
    let clash = null;
    if (car && start && end && end >= start) clash = store.findClash(car.id, { start, startTime: $('startTime').value || null, end, endTime: $('expectedReturnTime').value || null });
    clashEl.hidden = !clash;
    if (clash) clashEl.innerHTML = html`This car is not available for these dates <b>— ${clash.kind === 'tour' ? 'Tour' : 'Rental'} ${formatDate(clash.start)} → ${formatDate(clash.end)}</b>`.s;
    el.querySelector('#save').disabled = !!clash || !cars.length;
    const cust = store.customerById($('customerId').value);
    el.querySelector('#flagged').hidden = !cust?.flagged;
    $('expectedReturnDate').min = start;
    return { paid };
  }
  $('carId').addEventListener('change', () => {
    const car = cars.find((c) => c.id === Number($('carId').value));
    if (car) { if (car.dailyRate > 0) $('dailyRate').value = toRials(car.dailyRate); $('odometerOut').value = car.odometer; }
    recalc();
  });
  $('agreedTotal').addEventListener('input', () => { totalTouched = true; });
  f.addEventListener('input', recalc);
  f.addEventListener('change', recalc);
  recalc();

  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const err = el.querySelector('#err');
    const d = formData(f);
    if (!d.customerId) { err.textContent = 'Choose a customer'; err.hidden = false; return; }
    if (!d.expectedReturnDate) { err.textContent = 'Expected return date is required'; err.hidden = false; return; }
    const { paid } = recalc();
    if (d.payMode === 'partial' && paid <= 0) { err.textContent = 'Enter the amount paid now'; err.hidden = false; return; }
    d.paidNow = toRials(paid);
    if (attempt(() => store.createRental(d), err)) go('rentals');
  });
}

/* ---------- rental record: one predominant action, then quiet secondaries ---------- */
export function detail(el, id) {
  const r = store.rentalDetail(id);
  if (!r) return go('rentals');
  const owner = store.isOwner();
  const now = nowParts();
  const late = r.status === 'active' && store.isOverdue(r, now);
  const lateDays = late ? daysBetween(r.expectedReturnDate, now.date) : 0;
  const today = todayStr();

  mount(el, html`<div class="wrap">
    <div class="page-head" style="align-items:flex-start">
      <div>
        <a class="back" href="#/rentals">← Rentals</a>
        <h1 style="margin-top:4px">Rental #${r.id}</h1>
        <div class="page-sub">
          ${store.can('cars') ? html`<a href="#/cars/${r.carId}">${r.car.make} ${r.car.model} ${plate(r.car.plate)}</a>` : html`<span style="display:inline-flex;gap:8px;align-items:center">${r.car.make} ${r.car.model} ${plate(r.car.plate)}</span>`}
          <span>·</span>
          ${store.can('customers') ? html`<a href="#/customers/${r.customerId}">${r.customer.name}</a>` : html`<span>${r.customer.name}</span>`}
          ${late ? badge(`Overdue${lateDays > 0 ? ` — ${lateDays} days` : ''}`, 'danger') : rentalBadge(r, now)}
        </div>
      </div>
      <div class="actions">
        ${r.status === 'booked' ? html`<button class="btn btn-primary" id="start">Hand over the car</button>` : ''}
        ${r.status === 'active' ? linkBtn(`rentals/${r.id}/close`, 'Close contract') : ''}
        ${linkBtn(`rentals/${r.id}/edit`, 'Edit', 'secondary')}
        ${linkBtn(`rentals/${r.id}/contract`, 'Contract', 'secondary')}
        ${owner ? html`<button class="btn-text-danger" id="del">Delete</button>` : ''}
      </div>
    </div>
    <div class="alert-box" id="err" hidden></div>
    ${r.customer.flagged ? html`<div class="alert-box">This customer is blacklisted</div>` : ''}
    <div class="g4">
      ${stat('Agreed total', money(r.agreedTotal))}
      ${stat('Paid', money(r.paid), 'success')}
      ${stat('Balance due', money(r.balance), r.balance > 0 ? 'warning' : 'success')}
      ${stat('Deposit held', money(r.depositHeld))}
    </div>
    <div class="card pad">
      <dl class="dl">
        ${dItem('Start date', formatDateTime(r.startDate, r.startTime))}
        ${dItem('Expected return', formatDateTime(r.expectedReturnDate, r.expectedReturnTime))}
        ${dItem('Actual return', formatDateTime(r.actualReturnDate, r.actualReturnTime))}
        ${dItem('Handed over', formatDateTime(r.handedOverDate, r.handedOverTime))}
        ${dItem('Daily rate', money(r.dailyRate))}
        ${dItem('Odometer out', r.odometerOut ? km(r.odometerOut) : '—')}
        ${dItem('Odometer in', r.odometerIn ? km(r.odometerIn) : '—')}
        ${dItem('Fuel level out', r.fuelOut || '—')}
        ${dItem('Fuel level in', r.fuelIn || '—')}
      </dl>
      ${r.conditionOutNotes || r.conditionInNotes ? html`<div class="notes">
        ${r.conditionOutNotes ? html`<div><div class="small muted">Condition notes (checkout)</div><div>${r.conditionOutNotes}</div></div>` : ''}
        ${r.conditionInNotes ? html`<div><div class="small muted">Condition notes (return)</div><div>${r.conditionInNotes}</div></div>` : ''}</div>` : ''}
    </div>
    <div class="card">
      ${cardHeader('Payments')}
      <div class="disclosure" id="disc"><button class="btn btn-secondary" type="button" id="open-pay">+ Record payment</button></div>
      ${r.payments.length === 0 ? empty('—') : table(['Date', 'Amount', '', 'Notes', ''], r.payments.map((p) => html`<tr>
        <td class="nowrap">${formatDate(p.date)}</td>
        <td class="nowrap strong ${p.type === 'deposit_refund' ? 't-red6' : ''}" style="${p.type === 'deposit_refund' ? '' : 'color:var(--z800)'}">${p.type === 'deposit_refund' ? '−' : ''}${money(p.amount)}</td>
        <td class="nowrap">${badge(PAY_TYPE_LABEL[p.type], p.type === 'deposit' ? 'info' : p.type === 'deposit_refund' ? 'warning' : 'default')} <span class="small muted">${METHOD_LABEL[p.method]}</span></td>
        <td>${p.note || '—'}</td>
        <td class="end"><a class="link-gold" href="#/rentals/${r.id}/receipt/${p.id}">Print</a>${owner ? html` <button class="link-danger" data-del-pay="${p.id}">Delete</button>` : ''}</td></tr>`))}
    </div>
  </div>`);

  const err = el.querySelector('#err');
  el.querySelector('#start')?.addEventListener('click', () => { if (attempt(() => store.startRental(r.id), err)) go('rentals'); });
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (await confirmDialog('Delete this rental with all its payments and photos? This cannot be undone.')) { store.deleteRental(r.id); go('rentals'); }
  });
  el.querySelectorAll('[data-del-pay]').forEach((b) => b.addEventListener('click', async () => {
    if (await confirmDialog('Are you sure you want to delete this payment?')) { attempt(() => store.deletePayment(b.dataset.delPay)); rerender(); }
  }));
  el.querySelector('#open-pay').addEventListener('click', () => {
    const disc = el.querySelector('#disc');
    disc.classList.add('open');
    mount(disc, html`<form class="form-row" id="payf" novalidate>
      ${field('Amount (OMR)', html`<input class="input" type="number" min="0.001" step="0.001" name="amount" required value="${r.balance > 0 ? toRials(r.balance) : ''}">`, { required: true })}
      ${field('Date', html`<input class="input" type="date" name="date" value="${today}" required>`, { required: true })}
      ${field('Payment type', html`<select class="input" name="type">${options(Object.entries(PAY_TYPE_LABEL), 'rent')}</select>`)}
      ${field('Payment method', html`<select class="input" name="method">${options(METHODS, 'cash')}</select>`)}
      ${field('Notes', html`<input class="input" name="note">`)}
      <button class="btn btn-primary" type="submit">Save</button>
    </form><div class="alert-box" id="payerr" hidden style="margin-top:10px"></div>
    <button type="button" class="link-quiet small" id="close-pay" style="margin-top:12px">Cancel</button>`);
    disc.querySelector('#close-pay').addEventListener('click', rerender);
    disc.querySelector('#payf').addEventListener('submit', (e) => {
      e.preventDefault();
      if (attempt(() => store.addPayment(r.id, formData(e.target)), disc.querySelector('#payerr'))) rerender();
    });
    disc.querySelector('input').focus();
  });
}

/* ---------- close contract: return, settle the balance, refund the deposit, in one act ---------- */
export function close(el, id) {
  const r = store.rentalDetail(id);
  if (!r) return go('rentals');
  if (r.status !== 'active') return go(`rentals/${id}`);
  const today = todayStr();
  const late = store.isOverdue(r);
  const lateDays = late ? Math.max(0, daysBetween(r.expectedReturnDate, today)) : 0;
  const extra = lateDays * r.dailyRate;
  const outstanding = Math.max(0, r.balance + extra);

  mount(el, html`<div class="wrap narrow">
    <div>
      <a class="back" href="#/rentals/${r.id}">← Rental #${r.id}</a>
      <h1 style="margin-top:4px;font-size:24px">Close contract</h1>
      <div class="page-sub">${r.car.make} ${r.car.model} ${plate(r.car.plate)} <span>·</span> ${r.customer.name}
        ${late ? badge(`Overdue${lateDays > 0 ? ` — ${lateDays} days` : ''}`, 'danger') : ''}</div>
    </div>
    <div class="card pad"><dl class="sum flat">
      <div><dt>Agreed total</dt><dd>${money(r.agreedTotal)}</dd></div>
      <div><dt>Paid</dt><dd class="t-em">${money(r.paid)}</dd></div>
      <div><dt>Balance due</dt><dd class="b ${r.balance > 0 ? 't-or' : 't-em'}">${money(r.balance)}</dd></div>
      <div><dt>Deposit held</dt><dd>${money(r.depositHeld)}</dd></div>
    </dl></div>
    <form id="f" class="form-col" novalidate>
      <div class="card pad form-grid">
        ${field('Actual return', dateTime('actualReturnDate', today, 'actualReturnTime', nowTimeStr(), 'Return time'), { required: true })}
        ${field('Odometer in', html`<input class="input" type="number" name="odometerIn" min="${r.odometerOut ?? 0}" placeholder="${r.odometerOut ? `Out: ${r.odometerOut}` : ''}">`)}
        ${field('Fuel level in', html`<select class="input" name="fuelIn">${options(FUEL, '')}</select>`)}
        ${field(`Suggested extra charge${late ? ` (${lateDays} days)` : ''}`, html`<input class="input" type="number" min="0" step="0.001" name="extraCharge" value="${toRials(extra)}">`)}
        ${field('Collect now (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="collectNow" value="${toRials(outstanding)}">`)}
        ${field('Payment method', html`<select class="input" name="paymentMethod">${options(METHODS, 'cash')}</select>`)}
        ${field('Refund amount (OMR)', html`<input class="input" type="number" min="0" step="0.001" max="${toRials(r.depositHeld)}" name="refundAmount" value="${toRials(r.depositHeld)}">`)}
        <div class="span-2">${field('Condition notes (return)', html`<textarea class="input" name="conditionInNotes" rows="2"></textarea>`)}</div>
      </div>
      <div class="alert-box" id="err" hidden></div>
      <div class="actions"><button class="btn btn-primary" type="submit">Close contract</button><a class="link-quiet" href="#/rentals/${r.id}">Cancel</a></div>
    </form>
  </div>`);
  const f = el.querySelector('#f');
  // Late days follow the return date the user picks, like the real form's suggestion.
  f.elements.actualReturnDate.addEventListener('change', () => {
    const d = f.elements.actualReturnDate.value;
    const ld = d ? Math.max(0, daysBetween(r.expectedReturnDate, d)) : 0;
    f.elements.extraCharge.value = toRials(ld * r.dailyRate);
    f.elements.collectNow.value = toRials(Math.max(0, r.balance + ld * r.dailyRate));
  });
  f.elements.extraCharge.addEventListener('input', () => {
    f.elements.collectNow.value = toRials(Math.max(0, r.balance + (toBaisa(f.elements.extraCharge.value) || 0)));
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (attempt(() => store.returnRental(r.id, formData(f)), el.querySelector('#err'))) go('rentals');
  });
}

/* ---------- edit: the single edit path (extending = changing the return date and total) ---------- */
export function edit(el, id) {
  const r = store.rentalDetail(id);
  if (!r) return go('rentals');
  const customers = [...store.db().customers].sort((a, b) => a.name.localeCompare(b.name));
  mount(el, html`<div class="wrap">
    <div><a class="back" href="#/rentals/${r.id}">← Rental #${r.id}</a><h1 style="margin-top:4px;font-size:24px">Edit rental</h1>
      <div class="page-sub">${r.car.make} ${r.car.model} ${plate(r.car.plate)}</div></div>
    <form id="f" class="form-col" novalidate>
      <div class="form-grid">
        ${field('Customer', html`<select class="input" name="customerId">${options(customers.map((c) => [c.id, c.name]), r.customerId)}</select>`, { required: true })}
        <div></div>
        ${field('Start date', dateTime('startDate', r.startDate, 'startTime', r.startTime || '', 'Pickup time'), { required: true })}
        ${field('Expected return', dateTime('expectedReturnDate', r.expectedReturnDate, 'expectedReturnTime', r.expectedReturnTime || '', 'Due back time'), { required: true })}
        ${field('Daily rate (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="dailyRate" value="${toRials(r.dailyRate)}">`, { required: true })}
        ${field('Agreed total (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="agreedTotal" value="${toRials(r.agreedTotal)}"><span class="hint" id="calc"></span>`, { required: true })}
        ${field('Deposit (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="depositAmount" value="${toRials(r.depositAmount)}">`)}
        ${field('Odometer out', html`<input class="input" type="number" min="0" name="odometerOut" value="${r.odometerOut ?? ''}">`)}
        ${field('Fuel level out', html`<select class="input" name="fuelOut">${options(FUEL, r.fuelOut || '')}</select>`)}
        <div class="span-2">${field('Condition notes (checkout)', html`<textarea class="input" name="conditionOutNotes" rows="3">${r.conditionOutNotes || ''}</textarea>`)}</div>
      </div>
      <div class="alert-box" id="err" hidden></div>
      <div class="actions"><button class="btn btn-primary" type="submit">Save</button><a class="link-quiet" href="#/rentals/${r.id}">Cancel</a></div>
    </form></div>`);
  const f = el.querySelector('#f');
  const calc = () => {
    const s = f.elements.startDate.value, e = f.elements.expectedReturnDate.value;
    const days = s && e && e >= s ? rentalDays(s, e) : 0;
    const rate = toBaisa(f.elements.dailyRate.value) || 0;
    el.querySelector('#calc').textContent = days ? `Suggested: ${days} ${days === 1 ? 'day' : 'days'} × ${money(rate)} = ${money(days * rate)}` : '';
  };
  f.addEventListener('input', calc); calc();
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (attempt(() => store.updateRental(r.id, formData(f)), el.querySelector('#err'))) go('rentals');
  });
}

/* ---------- printable documents ---------- */
const docRow = (l, v) => html`<div class="doc-row"><span>${l}</span><span>${v}</span></div>`;
function docHead(title, metaL, metaR) {
  const st = store.settings();
  return html`<header class="doc-head"><h1>${st.businessName || 'Wadi Drive Car Rental'}</h1>
    ${st.businessPhone ? html`<div class="small" dir="ltr" style="margin-top:4px">${st.businessPhone}</div>` : ''}
    ${st.businessAddress ? html`<div class="small">${st.businessAddress}</div>` : ''}
    <h2>${title}</h2><div class="meta"><span>${metaL}</span><span>${metaR}</span></div></header>`;
}
export function docTools(back, backLabel) {
  return html`<div class="doc-tools no-print"><a class="back" href="#/${back}">← ${backLabel}</a><button class="btn btn-secondary" type="button" onclick="window.print()">${icon('print')} Print</button></div>`;
}

export function contract(el, id) {
  const r = store.rentalDetail(id);
  if (!r) return go('rentals');
  const st = store.settings();
  const days = rentalDays(r.startDate, r.expectedReturnDate);
  mount(el, html`<div class="doc">
    ${docTools(`rentals/${r.id}`, `Rental #${r.id}`)}
    ${docHead('Car Rental Agreement', `Contract No.: ${r.id}`, `Date: ${formatDate(r.createdAt.slice(0, 10))}`)}
    <div class="doc-2">
      <section><h3>Lessee (Customer)</h3>
        ${docRow('Full name', r.customer.name)}${docRow('Phone', r.customer.phone)}${docRow('License number', r.customer.licenseNumber || '—')}
        ${docRow('National ID / Passport', r.customer.nationalId || '—')}${docRow('Address', r.customer.address || '—')}</section>
      <section><h3>Vehicle details</h3>
        ${docRow('Plate number', r.car.plate)}${docRow('Make / Model', `${r.car.make} ${r.car.model}`)}${docRow('Year', r.car.year || '—')}
        ${docRow('Color', r.car.color || '—')}${docRow('Odometer out', r.odometerOut ? km(r.odometerOut) : '—')}${docRow('Fuel level out', r.fuelOut || '—')}</section>
    </div>
    <section class="doc-sec"><h3>Rental terms</h3>
      <div class="doc-2 tight">
        ${docRow('From', formatDateTime(r.startDate, r.startTime))}${docRow('To', formatDateTime(r.expectedReturnDate, r.expectedReturnTime))}
        ${docRow('Duration', `${days} ${days === 1 ? 'day' : 'days'}`)}${docRow('Daily rate', `${money(r.dailyRate)} per day`)}
        ${docRow('Agreed total', money(r.agreedTotal))}${docRow('Deposit', money(r.depositAmount))}
        ${docRow('Paid', money(r.paid))}${docRow('Balance due', money(r.balance))}
      </div>
      ${r.balance <= 0 && r.agreedTotal > 0 ? html`<div class="stamp">PAID IN FULL</div>` : ''}
      ${r.conditionOutNotes ? html`<div class="small" style="margin-top:12px"><span class="muted">Condition notes (checkout): </span>${r.conditionOutNotes}</div>` : ''}
    </section>
    ${st.contractTerms ? html`<section class="doc-sec"><h3>Terms &amp; conditions</h3><div class="doc-terms">${st.contractTerms}</div></section>` : ''}
    <section class="doc-sign"><div>Lessor signature</div><div>Lessee signature</div></section>
  </div>`);
}

export function receipt(el, id, paymentId) {
  const r = store.rentalDetail(id);
  const p = r?.payments.find((x) => x.id === Number(paymentId));
  if (!r || !p) return go('rentals');
  const refund = p.type === 'deposit_refund';
  // The account as of this payment, so an old receipt still reads true.
  const paidToDate = r.payments.filter((x) => x.id <= p.id && (x.type === 'rent' || x.type === 'other')).reduce((a, x) => a + x.amount, 0);
  const balanceAfter = r.agreedTotal - paidToDate;
  mount(el, html`<div class="doc narrow">
    ${docTools(`rentals/${r.id}`, `Rental #${r.id}`)}
    ${docHead(refund ? 'Disbursement Voucher' : 'Payment Receipt', `Receipt No.: ${p.id}`, `Date: ${formatDate(p.date)}`)}
    <div class="amount-box"><small>${refund ? 'Amount paid out' : 'Amount received'}</small><div>${money(p.amount)}</div></div>
    <section>
      ${docRow(refund ? 'Paid to' : 'Received from', r.customer.name)}${docRow('Phone', r.customer.phone)}
      ${docRow('For rental', `#${r.id} — ${r.car.make} ${r.car.model} (${r.car.plate})`)}
      ${docRow('Payment type', PAY_TYPE_LABEL[p.type])}${docRow('Payment method', METHOD_LABEL[p.method])}
      ${p.note ? docRow('Notes', p.note) : ''}
    </section>
    <section class="doc-sec"><h3>Rental account after this payment</h3>
      ${docRow('Agreed total', money(r.agreedTotal))}${docRow('Paid', money(paidToDate))}${docRow('Balance due', money(balanceAfter))}
      ${balanceAfter <= 0 && !refund ? html`<div class="stamp">PAID IN FULL</div>` : ''}
    </section>
    <section class="doc-sign"><div>Issued by</div><div>Receiver signature</div></section>
  </div>`);
}
