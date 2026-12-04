import { html, mount, card, cardHeader, badge, empty, table, linkBtn, field, detail as dItem, money, formatDate, go, attempt, confirmDialog, formData, query } from '../lib.js';
import * as store from '../store.js';
import { rentalBadge } from './common.js';

export function list(el) {
  const all = [...store.db().customers].sort((a, b) => b.id - a.id);
  mount(el, html`<div class="wrap">
    <div class="page-head"><h1>Customers</h1>${linkBtn('customers/new', '+ Add customer')}</div>
    ${card(all.length === 0 ? empty('No customers yet.') : table(['Full name', 'Phone', 'License expiry', ''], all.map((c) => html`
      <tr data-href="customers/${c.id}"><td class="lead"><a href="#/customers/${c.id}">${c.name}</a></td>
      <td class="nowrap" dir="ltr" style="text-align:left">${c.phone}</td><td class="nowrap">${formatDate(c.licenseExpiry)}</td>
      <td>${c.flagged ? badge('Blacklisted', 'danger') : ''}</td></tr>`)))}
  </div>`);
}

export function detail(el, id) {
  const c = store.customerById(id);
  if (!c) return go('customers');
  const owner = store.isOwner();
  const rentals = store.db().rentals.filter((r) => r.customerId === c.id).sort((a, b) => b.id - a.id);
  mount(el, html`<div class="wrap">
    <div class="page-head">
      <div><a class="back" href="#/customers">← Customers</a><h1 style="margin-top:4px">${c.name}</h1>
        ${c.flagged ? html`<div style="margin-top:4px">${badge('This customer is blacklisted', 'danger')}</div>` : ''}</div>
      <div class="actions">
        ${linkBtn(`customers/${c.id}/edit`, 'Edit', 'secondary')}
        ${owner && rentals.length === 0 ? html`<button class="btn-text-danger" id="del">Delete</button>` : ''}
      </div>
    </div>
    <div class="card pad"><dl class="dl c3">
      ${dItem('Phone', html`<span dir="ltr">${c.phone}</span>`)}${dItem('License number', c.licenseNumber || '—')}${dItem('License expiry', formatDate(c.licenseExpiry))}
      ${dItem('National ID / Passport', c.nationalId || '—')}${dItem('Address', c.address || '—')}${dItem('Notes', c.notes || '—')}
    </dl></div>
    ${card(html`${cardHeader('Documents (ID / license scans)')}<div class="pad small muted">In the real system staff photograph the ID and licence with the phone camera when registering the customer (each scan compressed to under 1 MB). Uploads are switched off in this demo.</div>`)}
    ${card(html`${cardHeader('Rental history')}${rentals.length === 0 ? empty('No rentals yet.') : table(['Car', 'Start date', 'Expected return', 'Total', 'Status'], rentals.map((r) => {
      const car = store.carById(r.carId);
      return html`<tr data-href="rentals/${r.id}"><td class="lead"><a href="#/rentals/${r.id}">${car ? `${car.make} ${car.model} — ${car.plate}` : '—'}</a></td>
        <td class="nowrap">${formatDate(r.startDate)}</td><td class="nowrap">${formatDate(r.actualReturnDate ?? r.expectedReturnDate)}</td>
        <td class="nowrap">${money(r.agreedTotal)}</td><td>${rentalBadge(r)}</td></tr>`;
    }))}`)}
  </div>`);
  el.querySelector('#del')?.addEventListener('click', async () => {
    if (await confirmDialog('Are you sure you want to delete this customer?')) { if (attempt(() => store.deleteCustomer(c.id))) go('customers'); }
  });
}

/** Shared by create and edit. A customer added from inside the new-rental form returns to it. */
export function form(el, id) {
  const c = id ? store.customerById(id) : null;
  if (id && !c) return go('customers');
  const returnTo = !c && query().returnTo === 'rentals/new' ? 'rentals/new' : null;
  const back = c ? `customers/${c.id}` : returnTo || 'customers';
  mount(el, html`<div class="wrap">
    <div><a class="back" href="#/${back}">← ${c ? c.name : returnTo ? 'New rental' : 'Customers'}</a><h1 style="margin-top:4px;font-size:24px">${c ? 'Edit customer' : 'Add customer'}</h1></div>
    <form id="f" class="form-grid" style="max-width:42rem" novalidate>
      ${field('Full name', html`<input class="input" name="name" value="${c?.name ?? ''}" required>`, { required: true })}
      ${field('Phone', html`<input class="input" name="phone" dir="ltr" value="${c?.phone ?? ''}" placeholder="+968" required>`, { required: true })}
      ${field('License number', html`<input class="input" name="licenseNumber" value="${c?.licenseNumber ?? ''}">`)}
      ${field('License expiry', html`<input class="input" type="date" name="licenseExpiry" value="${c?.licenseExpiry ?? ''}">`)}
      ${field('National ID / Passport', html`<input class="input" name="nationalId" value="${c?.nationalId ?? ''}">`)}
      ${field('Address', html`<input class="input" name="address" value="${c?.address ?? ''}">`)}
      <div class="span-2">${field('Notes', html`<textarea class="input" name="notes" rows="3">${c?.notes ?? ''}</textarea>`)}</div>
      <label class="check span-2"><input type="checkbox" name="flagged" ${c?.flagged ? 'checked' : ''}> Blacklisted</label>
      <div class="span-2 alert-box" id="err" hidden></div>
      <div class="span-2"><button class="btn btn-primary" type="submit">Save</button></div>
    </form></div>`);
  el.querySelector('#f').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    let created = null;
    if (!attempt(() => { if (c) store.updateCustomer(c.id, d); else created = store.createCustomer(d); }, el.querySelector('#err'))) return;
    go(returnTo && created ? `rentals/new?customerId=${created.id}` : 'customers');
  });
}
