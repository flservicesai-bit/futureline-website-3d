import { html, mount, card, cardHeader, stat, badge, plate, empty, table, field, options, money, formatDate, todayStr, query, go, rerender, attempt, confirmDialog, formData } from '../lib.js';
import * as store from '../store.js';

const CATEGORY = [['maintenance', 'Maintenance'], ['insurance', 'Insurance'], ['registration', 'Registration'], ['fuel', 'Fuel'], ['fine', 'Traffic fine'], ['other', 'Other']];
const CAT = Object.fromEntries(CATEGORY);

/** Monthly collected / spent / net, tour money in its own card, per-car profit, expenses, payments in. */
export { moneyPage as money };
function moneyPage(el) {
  const s = store.db();
  const q = query();
  const month = /^\d{4}-\d{2}$/.test(q.month || '') ? q.month : todayStr().slice(0, 7);
  const inMonth = (d) => d.startsWith(month);
  const monthPayments = s.payments.filter((p) => (p.type === 'rent' || p.type === 'other') && inMonth(p.date)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const monthExpenses = s.expenses.filter((e) => inMonth(e.date));
  const monthMaint = s.maintenance.filter((l) => inMonth(l.date));
  const tf = store.tourFinance();
  const collected = monthPayments.reduce((a, p) => a + p.amount, 0) + tf.collectedIn(month);
  const spent = monthExpenses.reduce((a, e) => a + e.amount, 0) + monthMaint.reduce((a, l) => a + l.cost, 0) + tf.payoutsIn(month) + tf.otherFeesIn(month);
  const cancelled = new Set(s.rentals.filter((r) => r.status === 'cancelled').map((r) => r.id));
  const rentalCar = new Map(s.rentals.map((r) => [r.id, r.carId]));
  const perCar = s.cars.map((car) => {
    const revenue = s.payments.filter((p) => (p.type === 'rent' || p.type === 'other') && !cancelled.has(p.rentalId) && rentalCar.get(p.rentalId) === car.id).reduce((a, p) => a + p.amount, 0)
      + tf.live.filter((x) => x.carId === car.id).reduce((a, x) => a + x.carFee, 0);
    const carSpent = s.expenses.filter((e) => e.carId === car.id).reduce((a, e) => a + e.amount, 0) + s.maintenance.filter((l) => l.carId === car.id).reduce((a, l) => a + l.cost, 0);
    return { car, revenue, spent: carSpent, profit: revenue - carSpent };
  });
  const today = todayStr();

  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Money</h1>
      <form id="mf" class="actions"><input class="input" type="month" name="month" value="${month}" style="width:auto" aria-label="Month"><button class="btn btn-secondary" type="submit">Month</button></form>
    </div>
    <div class="g3 keep">
      ${stat('Collected', money(collected), 'success')}
      ${stat('Spent', money(spent), 'danger')}
      ${stat('Net', money(collected - spent), collected - spent >= 0 ? 'success' : 'danger')}
    </div>
    <p class="small muted" style="margin-top:-12px">Deposits are excluded from collected/net figures</p>
    ${store.can('guides') || tf.all.length ? card(html`${cardHeader('Tours', store.can('guides') ? html`<a href="#/tours">Tours →</a>` : '')}
      <div class="g3 pad">
        ${stat('Car fee (office revenue) — Month', money(tf.carFeesIn(month)), 'success')}
        ${stat('Tour guide fee — Month', money(tf.guideFeesIn(month)))}
        ${stat('Owed to tour guides', money(Math.max(0, tf.owedToGuides)), tf.owedToGuides > 0 ? 'warning' : 'success')}
      </div>
      <p class="small muted" style="padding:0 16px 16px">Tour money is shown separately: the car fee is office revenue, while the tour guide fee only passes through on its way to the guide.</p>`) : ''}
    ${card(html`${cardHeader('Profit per car (all time)')}${table(['Car', 'Revenue', 'Total expenses', 'Profit'], perCar.map(({ car, revenue, spent: cs, profit }) => html`
      <tr ${store.can('cars') ? html`data-href="cars/${car.id}"` : ''}><td class="lead">${store.can('cars') ? html`<a href="#/cars/${car.id}">${car.make} ${car.model} ${plate(car.plate)}</a>` : html`<span style="display:inline-flex;gap:8px;align-items:center;white-space:nowrap">${car.make} ${car.model} ${plate(car.plate)}</span>`}</td>
      <td class="nowrap t-em6">${money(revenue)}</td><td class="nowrap t-red6">${money(cs)}</td>
      <td class="nowrap strong ${profit >= 0 ? 't-em' : 't-red'}">${money(profit)}</td></tr>`))}`)}
    <div class="card">
      ${cardHeader('Expenses')}
      <div class="pad" style="border-bottom:1px solid var(--z100)">
        <form class="form-row" id="ef" novalidate>
          ${field('Amount (OMR)', html`<input class="input" type="number" min="0.001" step="0.001" name="amount" required>`, { required: true })}
          ${field('Date', html`<input class="input" type="date" name="date" value="${today}" required>`, { required: true })}
          ${field('Category', html`<select class="input" name="category">${options(CATEGORY, 'other')}</select>`)}
          ${field('Car', html`<select class="input" name="carId"><option value="">General (no car)</option>${options(s.cars.map((c) => [c.id, `${c.make} ${c.model} — ${c.plate}`]), '')}</select>`)}
          ${field('Description', html`<input class="input" name="description">`)}
          <button class="btn btn-secondary" type="submit">+ Add expense</button>
        </form>
        <div class="alert-box" id="eerr" hidden style="margin-top:10px"></div>
      </div>
      ${s.expenses.length === 0 ? empty('—') : table(['Date', 'Description', 'Car', 'Amount', ''], s.expenses.slice(0, 50).map((e) => {
        const car = e.carId ? store.carById(e.carId) : null;
        return html`<tr><td class="nowrap">${formatDate(e.date)}</td><td class="dark">${badge(CAT[e.category])} <span style="margin-left:4px">${e.description}</span></td>
          <td class="nowrap">${car ? `${car.make} ${car.model} — ${car.plate}` : 'General (no car)'}</td><td class="nowrap dark">${money(e.amount)}</td>
          <td class="end"><button class="link-danger" data-del="${e.id}">Delete</button></td></tr>`;
      }))}
    </div>
    ${card(html`${cardHeader('Payments in')}${monthPayments.length === 0 ? empty('—') : table(['Date', 'Amount', ''], monthPayments.map((p) => html`<tr>
      <td class="nowrap">${formatDate(p.date)}</td><td class="nowrap strong" style="color:var(--z800)">${money(p.amount)}</td>
      <td>${store.can('rentals') ? html`<a class="link-quiet" href="#/rentals/${p.rentalId}">Rental #${p.rentalId}</a>` : `Rental #${p.rentalId}`}</td></tr>`))}`)}
  </div>`);

  el.querySelector('#mf').addEventListener('submit', (e) => { e.preventDefault(); const m = e.target.elements.month.value; go(m ? `money?month=${m}` : 'money'); });
  el.querySelector('#ef').addEventListener('submit', (e) => {
    e.preventDefault();
    if (attempt(() => store.addExpense(formData(e.target)), el.querySelector('#eerr'))) rerender();
  });
  el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    if (await confirmDialog('Are you sure you want to delete this expense?')) { store.deleteExpense(b.dataset.del); rerender(); }
  }));
}
