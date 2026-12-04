import {
  html, mount, card, cardHeader, stat, badge, plate, empty, table, linkBtn, field, options,
  money, toRials, km, formatDate, todayStr, go, rerender, attempt, confirmDialog, formData,
} from '../lib.js';
import * as store from '../store.js';
import { rentalBadge } from './common.js';

const CATEGORY = { maintenance: 'Maintenance', insurance: 'Insurance', registration: 'Registration', fuel: 'Fuel', fine: 'Traffic fine', other: 'Other' };

function carStatusBadge(car, busy) {
  if (car.status === 'retired') return badge('Retired');
  if (car.status === 'maintenance') return badge('In maintenance', 'warning');
  const b = busy.get(car.id);
  if (b?.kind === 'rented') return badge('Rented out', 'info');
  if (b?.kind === 'tour') return badge('On tour', 'info');
  return badge('Available', 'success');
}

export function list(el) {
  const cars = [...store.db().cars].sort((a, b) => a.id - b.id);
  const busy = store.fleetOccupancy();
  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Cars</h1>${linkBtn('cars/new', '+ Add car')}</div>
    ${card(cars.length === 0 ? empty('No cars yet. Add your first car.') : table(['Plate number', 'Make / Model', 'Odometer', 'Daily rate', 'Status'], cars.map((c) => html`
      <tr data-href="cars/${c.id}">
        <td class="lead"><a href="#/cars/${c.id}">${plate(c.plate)}</a></td>
        <td class="dark nowrap">${c.make} ${c.model} ${c.year ? `(${c.year})` : ''}</td>
        <td class="nowrap">${km(c.odometer)}</td>
        <td class="nowrap">${money(c.dailyRate)}</td>
        <td>${carStatusBadge(c, busy)}</td></tr>`)))}
  </div>`);
}

export function detail(el, id) {
  const s = store.db();
  const car = store.carById(id);
  if (!car) return go('cars');
  const owner = store.isOwner();
  const today = todayStr();
  const carRentals = s.rentals.filter((r) => r.carId === car.id).sort((a, b) => b.id - a.id);
  const expenses = s.expenses.filter((e) => e.carId === car.id);
  const logs = s.maintenance.filter((l) => l.carId === car.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const ids = new Set(carRentals.filter((r) => r.status !== 'cancelled').map((r) => r.id));
  const revenue = s.payments.filter((p) => ids.has(p.rentalId) && (p.type === 'rent' || p.type === 'other')).reduce((a, p) => a + p.amount, 0)
    + store.tourFinance().live.filter((t) => t.carId === car.id).reduce((a, t) => a + t.carFee, 0);
  const spent = expenses.reduce((a, e) => a + e.amount, 0) + logs.reduce((a, l) => a + l.cost, 0);
  const busy = store.fleetOccupancy();
  const expired = (d) => d && d < today;

  mount(el, html`<div class="wrap">
    <div class="page-head">
      <div><a class="back" href="#/cars">← Cars</a>
        <h1 style="margin-top:4px">${car.make} ${car.model} ${car.year ? `(${car.year})` : ''}</h1>
        <div class="page-sub">${plate(car.plate, 'lg')} ${carStatusBadge(car, busy)}</div></div>
      <div class="actions">
        ${linkBtn(`cars/${car.id}/edit`, 'Edit', 'secondary')}
        ${owner && carRentals.length === 0 ? html`<button class="btn-text-danger" id="del">Delete</button>` : ''}
      </div>
    </div>
    <div class="g4">
      ${stat('Odometer', km(car.odometer))}
      ${stat('Daily rate', money(car.dailyRate))}
      ${owner ? stat('Revenue', money(revenue), 'success') : ''}
      ${owner ? stat('Profit', money(revenue - spent), revenue - spent >= 0 ? 'success' : 'danger') : ''}
    </div>
    <div class="g4">
      <div class="card pad"><div class="small muted">Registration expiry</div><div class="strong ${expired(car.registrationExpiry) ? 't-red6' : ''}" style="margin-top:4px;font-weight:500">${formatDate(car.registrationExpiry)}</div></div>
      <div class="card pad"><div class="small muted">Insurance expiry</div><div class="strong ${expired(car.insuranceExpiry) ? 't-red6' : ''}" style="margin-top:4px;font-weight:500">${formatDate(car.insuranceExpiry)}</div></div>
      ${car.color ? html`<div class="card pad"><div class="small muted">Color</div><div style="margin-top:4px;font-weight:500">${car.color}</div></div>` : ''}
    </div>
    ${car.notes ? html`<div class="card pad" style="color:var(--z700)">${car.notes}</div>` : ''}
    <div class="card">
      ${cardHeader('Maintenance log')}
      <div class="pad" style="border-bottom:1px solid var(--z100)">
        <form class="form-row" id="mf" novalidate>
          ${field('Date', html`<input class="input" type="date" name="date" value="${today}" required>`, { required: true })}
          ${field('What was done', html`<input class="input" name="description" required>`, { required: true, cls: 'span-2' })}
          ${field('Cost (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="cost">`)}
          ${field('Odometer', html`<input class="input" type="number" min="0" name="odometer" placeholder="${car.odometer}">`)}
          ${field('Next service at (km)', html`<input class="input" type="number" min="0" name="nextServiceOdometer">`)}
          ${field('Next service date', html`<input class="input" type="date" name="nextServiceDate">`)}
          <button class="btn btn-secondary" type="submit">+ Add maintenance</button>
        </form>
        <div class="alert-box" id="merr" hidden style="margin-top:10px"></div>
      </div>
      ${logs.length === 0 ? empty('—') : table(['Date', 'What was done', 'Cost', 'Odometer', ''], logs.map((l) => html`<tr>
        <td class="nowrap">${formatDate(l.date)}</td><td class="dark">${l.description}${l.nextServiceOdometer || l.nextServiceDate ? html`<span class="sub">Next service: ${[l.nextServiceOdometer ? km(l.nextServiceOdometer) : '', l.nextServiceDate ? formatDate(l.nextServiceDate) : ''].filter(Boolean).join(' · ')}</span>` : ''}</td>
        <td class="nowrap">${money(l.cost)}</td><td class="nowrap">${l.odometer ? km(l.odometer) : '—'}</td>
        <td class="end">${owner ? html`<button class="link-danger" data-del-log="${l.id}">Delete</button>` : ''}</td></tr>`))}
    </div>
    ${owner ? card(html`${cardHeader(`Expenses (${money(spent)})`)}${expenses.length === 0 ? empty('—') : table(['Date', 'Description', 'Amount'], expenses.map((e) => html`<tr>
      <td class="nowrap">${formatDate(e.date)}</td><td class="dark">${badge(CATEGORY[e.category])} <span style="margin-left:4px">${e.description}</span></td><td class="nowrap">${money(e.amount)}</td></tr>`))}`) : ''}
    ${card(html`${cardHeader('Rental history')}${carRentals.length === 0 ? empty('No rentals yet.') : table(['Customer', 'Start date', 'Expected return', 'Total', 'Status'], carRentals.map((r) => html`
      <tr data-href="rentals/${r.id}"><td class="lead"><a href="#/rentals/${r.id}">${store.customerById(r.customerId)?.name ?? '—'}</a></td>
      <td class="nowrap">${formatDate(r.startDate)}</td><td class="nowrap">${formatDate(r.actualReturnDate ?? r.expectedReturnDate)}</td>
      <td class="nowrap">${money(r.agreedTotal)}</td><td>${rentalBadge(r)}</td></tr>`))}`)}
  </div>`);

  el.querySelector('#mf').addEventListener('submit', (e) => {
    e.preventDefault();
    if (attempt(() => store.addMaintenance(car.id, formData(e.target)), el.querySelector('#merr'))) rerender();
  });
  el.querySelectorAll('[data-del-log]').forEach((b) => b.addEventListener('click', async () => {
    if (await confirmDialog('Are you sure you want to delete this?')) { store.deleteMaintenance(b.dataset.delLog); rerender(); }
  }));
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (await confirmDialog('Are you sure you want to delete this car?')) { if (attempt(() => store.deleteCar(car.id))) go('cars'); }
  });
}

export function form(el, id) {
  const car = id ? store.carById(id) : null;
  if (id && !car) return go('cars');
  mount(el, html`<div class="wrap">
    <div><a class="back" href="#/${car ? `cars/${car.id}` : 'cars'}">← ${car ? `${car.make} ${car.model}` : 'Cars'}</a><h1 style="margin-top:4px;font-size:24px">${car ? 'Edit car' : 'Add car'}</h1></div>
    <form id="f" class="form-grid" style="max-width:42rem" novalidate>
      ${field('Plate number', html`<input class="input" name="plate" value="${car?.plate ?? ''}" placeholder="e.g. 1234 AB" required>`, { required: true })}
      ${field('Make', html`<input class="input" name="make" value="${car?.make ?? ''}" required>`, { required: true })}
      ${field('Model', html`<input class="input" name="model" value="${car?.model ?? ''}" required>`, { required: true })}
      ${field('Year', html`<input class="input" type="number" min="1980" max="2100" name="year" value="${car?.year ?? ''}">`)}
      ${field('Color', html`<input class="input" name="color" value="${car?.color ?? ''}">`)}
      ${field('Odometer (km)', html`<input class="input" type="number" min="0" name="odometer" value="${car?.odometer ?? 0}">`)}
      ${field('Daily rate (OMR)', html`<input class="input" type="number" min="0" step="0.001" name="dailyRate" value="${car ? toRials(car.dailyRate) : ''}">`)}
      ${field('Status', html`<select class="input" name="status">${options([['active', 'In service'], ['maintenance', 'In maintenance'], ['retired', 'Retired']], car?.status ?? 'active')}</select>`)}
      ${field('Registration expiry', html`<input class="input" type="date" name="registrationExpiry" value="${car?.registrationExpiry ?? ''}">`)}
      ${field('Insurance expiry', html`<input class="input" type="date" name="insuranceExpiry" value="${car?.insuranceExpiry ?? ''}">`)}
      <div class="span-2">${field('Notes', html`<textarea class="input" name="notes" rows="3">${car?.notes ?? ''}</textarea>`)}</div>
      <div class="span-2 alert-box" id="err" hidden></div>
      <div class="span-2"><button class="btn btn-primary" type="submit">Save</button></div>
    </form></div>`);
  el.querySelector('#f').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (attempt(() => (car ? store.updateCar(car.id, d) : store.createCar(d)), el.querySelector('#err'))) go('cars');
  });
}
