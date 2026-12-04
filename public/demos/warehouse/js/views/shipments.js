import {
  api, html, raw, mount, can, omr, usd, num, money, toNum, fmtDate, T, badge, shipmentTone, thumb, toast, icon,
  confirmDialog, formObject, pageHeader, stat, card, empty,
} from '../lib.js';
import { landedUnitCosts } from '../store.js';

const STEPS = ['ordered', 'production', 'shipped', 'arrived', 'received'];
const EDITABLE = ['ordered', 'production', 'shipped', 'arrived', 'cancelled'];

/* ------------------------------------------------------------------ list */
export async function renderList(view) {
  const rows = await api('/shipments');
  mount(view, html`
    ${pageHeader({
      title: 'Shipments', subtitle: 'Orders from the factory, from purchase order to stock on the shelf',
      actions: can('shipments.write') ? html`<a class="btn primary" href="#/shipments/new">+ New shipment</a>` : null,
    })}
    ${card({
      bodyCls: 'table-wrap',
      body: rows.length ? html`
        <table class="tbl">
          <thead><tr><th>Reference</th><th class="hide-sm">Supplier / factory</th><th>Status</th><th class="hide-md">Order date</th><th class="hide-sm">ETA</th>
            <th class="num">Units</th><th class="num hide-md">Factory total</th><th class="num">Landed total</th></tr></thead>
          <tbody>${rows.map((s) => html`
            <tr>
              <td><a class="link" href="#/shipments/${s.id}">${s.ref}</a>${s.containerNo ? html`<div class="meta">${s.containerNo}</div>` : ''}</td>
              <td class="hide-sm">${s.supplier}</td>
              <td>${badge(shipmentTone[s.status], T.shipmentStatus[s.status])}</td>
              <td class="hide-md muted nowrap">${fmtDate(s.orderDate)}</td>
              <td class="hide-sm muted nowrap">${s.status === 'received' ? fmtDate(s.receivedAt) : fmtDate(s.eta)}</td>
              <td class="num">${num(s.units)}</td>
              <td class="num hide-md muted">${usd(s.fobUsd)}</td>
              <td class="num strong">${omr(s.landedOmr)}</td>
            </tr>`)}</tbody>
        </table>` : empty('Nothing here yet.'),
    })}`);
}

/* ------------------------------------------------------------------ detail */
export async function renderDetail(view, { id }) {
  const { shipment: s, items } = await api(`/shipments/${id}`);
  const received = s.status === 'received';
  const cancelled = s.status === 'cancelled';
  const stepIdx = STEPS.indexOf(s.status);
  const write = can('shipments.write');

  mount(view, html`
    ${pageHeader({
      back: { href: '#/shipments', label: 'Shipments' },
      title: html`<span class="title-row">${s.ref} ${badge(shipmentTone[s.status], T.shipmentStatus[s.status])}</span>`,
      subtitle: `${s.supplier} · Order date: ${fmtDate(s.orderDate)}`,
      actions: write && !received ? html`<button class="btn danger" id="del" type="button">Delete</button>` : null,
    })}
    ${!cancelled ? html`<ol class="steps" aria-label="Progress">${STEPS.map((st, i) => html`
      <li class="${i <= stepIdx ? 'done' : ''}" ${i === stepIdx ? raw('aria-current="step"') : ''}><i></i><span>${T.shipmentStatus[st]}</span></li>`)}</ol>` : ''}
    <div class="stats">
      ${stat({ label: 'Units', value: num(s.units) })}
      ${stat({ label: 'Factory total (USD)', value: usd(s.fobUsd), sub: `× ${s.usdToOmr} = ${omr(s.fobOmr)}` })}
      ${stat({ label: 'Shipping costs', value: omr(s.extras), sub: 'freight + customs + clearing' })}
      ${stat({ tone: 'sea', label: 'Landed total', value: omr(s.landedOmr) })}
    </div>
    ${!received && !cancelled ? html`
      <div class="receive">
        <div><p class="strong">Receive into stock</p><p>Adds every item to stock and updates landed costs. Do this when the container is unloaded.</p></div>
        ${can('shipments.receive') ? html`<button class="btn accent" id="receive" type="button">${icon('check', 18)} Receive into stock</button>` : html`<span class="meta">Only Owner and Warehouse can receive stock</span>`}
      </div>` : ''}
    ${received ? html`<p class="received">${icon('check', 18)} Received on ${fmtDate(s.receivedAt)}. Stock and landed costs were updated.</p>` : ''}
    <div class="grid-3">
      ${card({
        title: 'Items', cls: 'span-2', bodyCls: 'table-wrap',
        body: html`
          <table class="tbl">
            <thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Unit price (USD)</th><th class="num hide-sm">Line (USD)</th><th class="num">Landed / unit (OMR)</th></tr></thead>
            <tbody>${items.map((i) => html`
              <tr>
                <td><a class="prod" href="#/products/${i.productId}">${thumb(i, 'sm')}<span><span class="link block">${i.name}</span><span class="meta">${i.sku}</span></span></a></td>
                <td class="num">${num(i.qty)}</td>
                <td class="num">${usd(i.unitCostUsd)}</td>
                <td class="num muted hide-sm">${usd(i.qty * i.unitCostUsd)}</td>
                <td class="num strong sea">${money(i.landedUnitOmr)}</td>
              </tr>`)}</tbody>
          </table>`,
      })}
      ${write ? card({
        title: 'Update shipment',
        body: html`
          <form id="upd" class="form-stack">
            ${!received ? html`
              <label>Status<select name="status">${EDITABLE.map((x) => html`<option value="${x}" ${x === s.status ? raw('selected') : ''}>${T.shipmentStatus[x]}</option>`)}</select></label>
              <label>ETA (expected arrival)<input name="eta" type="date" value="${s.eta || ''}"></label>
              <label>USD → OMR rate<input name="usdToOmr" type="number" step="0.0001" min="0" value="${s.usdToOmr}"></label>
              <label>Freight (OMR)<input name="freightOmr" type="number" step="0.001" min="0" value="${s.freightOmr}"></label>
              <label>Customs &amp; duty (OMR)<input name="customsOmr" type="number" step="0.001" min="0" value="${s.customsOmr}"></label>
              <label>Clearing &amp; other (OMR)<input name="otherOmr" type="number" step="0.001" min="0" value="${s.otherOmr}"></label>` : ''}
            <label>Container / B/L no.<input name="containerNo" maxlength="30" value="${s.containerNo}"></label>
            <label>Notes<textarea name="notes" rows="2" maxlength="500">${s.notes}</textarea></label>
            <p class="form-error" role="alert"></p>
            <button class="btn primary full" type="submit">Save</button>
          </form>`,
      }) : card({
        title: 'Details',
        body: html`<dl class="dl">
          <div><dt>ETA</dt><dd>${fmtDate(s.eta)}</dd></div>
          <div><dt>Container / B/L no.</dt><dd>${s.containerNo || '—'}</dd></div>
          <div><dt>USD → OMR rate</dt><dd>${s.usdToOmr}</dd></div>
        </dl>${s.notes ? html`<p class="note">${s.notes}</p>` : ''}`,
      })}
    </div>`);

  view.querySelector('#receive')?.addEventListener('click', async (e) => {
    const ok = await confirmDialog({ title: 'Receive into stock?', body: `Add all ${num(s.units)} units in ${s.ref} to stock and update their landed costs.`, ok: 'Receive into stock', tone: 'accent' });
    if (!ok) return;
    e.target.disabled = true;
    try {
      await api(`/shipments/${id}/receive`, { method: 'POST', body: {} });
      toast(`${s.ref} received: ${num(s.units)} units added to stock`, 'ok');
      await renderDetail(view, { id });
    } catch (ex) { toast(ex.message, 'error'); e.target.disabled = false; }
  });

  view.querySelector('#del')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: `Delete ${s.ref}?`, body: 'Are you sure? This cannot be undone.', ok: 'Delete', tone: 'danger-solid' });
    if (!ok) return;
    try {
      await api(`/shipments/${id}`, { method: 'DELETE' });
      toast('Shipment deleted', 'ok');
      location.hash = '#/shipments';
    } catch (ex) { toast(ex.message, 'error'); }
  });

  const form = view.querySelector('#upd');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    err.textContent = '';
    try {
      await api(`/shipments/${id}`, { method: 'PATCH', body: formObject(form) });
      toast('Shipment updated', 'ok');
      await renderDetail(view, { id });
    } catch (ex) { err.textContent = ex.message; }
  });
}

/* ------------------------------------------------------------------ new */
export async function renderNew(view) {
  const [products, defaults] = await Promise.all([api('/picker'), api('/shipments/defaults')]);
  let rows = [{ key: 1, productId: '', qty: '1', unitCostUsd: '' }];
  let rate = String(defaults.usdToOmr);
  const extras = { freightOmr: '', customsOmr: '', otherOmr: '' };

  const options = (sel) => html`<option value="">Select a product…</option>
    ${['gear', 'accessory'].map((t) => html`<optgroup label="${T.typesPlural[t]}">${products.filter((p) => p.type === t).map((p) =>
      html`<option value="${p.id}" ${String(p.id) === String(sel) ? raw('selected') : ''}>${p.sku} — ${p.name}</option>`)}</optgroup>`)}`;

  mount(view, html`
    ${pageHeader({ back: { href: '#/shipments', label: 'Shipments' }, title: 'New shipment', subtitle: 'An order from the factory. Stock goes up only when you receive it.' })}
    <form id="sform" class="form-cards" novalidate>
      ${card({
        body: html`<div class="fgrid three">
          <label>Supplier / factory *<input name="supplier" required maxlength="80" value="${defaults.supplier}"></label>
          <label>Reference<input name="ref" maxlength="30" placeholder="auto (PO-…)" class="upper"></label>
          <label>Container / B/L no.<input name="containerNo" maxlength="30" class="upper"></label>
          <label>Order date *<input name="orderDate" type="date" required value="${defaults.orderDate}"></label>
          <label>ETA (expected arrival)<input name="eta" type="date"></label>
          <label>USD → OMR rate<input name="usdToOmr" id="rate" type="number" step="0.0001" min="0" value="${rate}"></label>
        </div>`,
      })}
      <section class="card">
        <header class="card-h"><h2>Items</h2></header>
        <div class="table-wrap"><table class="tbl lines">
          <thead><tr><th class="w-prod">Product</th><th class="w-qty">Qty</th><th class="w-price">Unit price (USD)</th><th class="num hide-sm">Line (USD)</th><th class="num">Landed / unit (OMR)</th><th></th></tr></thead>
          <tbody id="lines"></tbody>
        </table></div>
        <div class="card-f"><button class="btn secondary" type="button" id="add">+ Add item</button></div>
      </section>
      ${card({
        title: 'Shipping costs',
        body: html`
          <p class="hint">Freight, customs and other costs are spread over the items by value to get the true landed cost.</p>
          <div class="fgrid three">
            <label>Freight (OMR)<input name="freightOmr" data-extra type="number" min="0" step="0.001"></label>
            <label>Customs &amp; duty (OMR)<input name="customsOmr" data-extra type="number" min="0" step="0.001"></label>
            <label>Clearing &amp; other (OMR)<input name="otherOmr" data-extra type="number" min="0" step="0.001"></label>
          </div>
          <dl class="totals" id="totals"></dl>`,
      })}
      ${card({ body: html`<label>Notes<textarea name="notes" rows="2" maxlength="500"></textarea></label>` })}
      <p class="form-error" role="alert"></p>
      <div class="form-actions"><button class="btn primary" type="submit">Save</button><a class="btn secondary" href="#/shipments">Cancel</a></div>
    </form>`);

  const form = view.querySelector('#sform');
  const tbody = view.querySelector('#lines');
  const items = () => rows.map((r) => ({ productId: Number(r.productId), qty: toNum(r.qty), unitCostUsd: toNum(r.unitCostUsd) }));

  function recalc() {
    const its = items();
    const ex = toNum(extras.freightOmr) + toNum(extras.customsOmr) + toNum(extras.otherOmr);
    const landed = landedUnitCosts(its, toNum(rate), ex);
    rows.forEach((r, i) => {
      const tr = tbody.querySelector(`[data-key="${r.key}"]`);
      tr.querySelector('.line').textContent = usd(its[i].qty * its[i].unitCostUsd);
      tr.querySelector('.landed').textContent = r.productId ? money(landed[i]) : '—';
    });
    const fob = its.reduce((a, i) => a + i.qty * i.unitCostUsd, 0);
    const units = its.reduce((a, i) => a + i.qty, 0);
    mount(view.querySelector('#totals'), html`
      <div><dt>Units</dt><dd>${num(units)}</dd></div>
      <div><dt>Factory total (USD)</dt><dd>${usd(fob)}</dd></div>
      <div><dt>Factory total (OMR)</dt><dd>${money(fob * toNum(rate))}</dd></div>
      <div><dt>Shipping costs</dt><dd>${money(ex)}</dd></div>
      <div class="grand"><dt>Landed total (OMR)</dt><dd>${money(fob * toNum(rate) + ex)}</dd></div>`);
  }

  function drawRows() {
    mount(tbody, html`${rows.map((r) => html`
      <tr data-key="${r.key}">
        <td data-label="Product"><select data-f="productId" aria-label="Product" required>${options(r.productId)}</select></td>
        <td data-label="Qty"><input data-f="qty" type="number" min="1" step="1" value="${r.qty}" aria-label="Quantity" required></td>
        <td data-label="Unit price (USD)"><input data-f="unitCostUsd" type="number" min="0" step="0.01" value="${r.unitCostUsd}" aria-label="Unit price in USD" required></td>
        <td class="num muted hide-sm line"></td>
        <td class="num strong sea landed" data-label="Landed / unit (OMR)"></td>
        <td class="num">${rows.length > 1 ? html`<button type="button" class="icon-btn" data-remove aria-label="Remove line">${icon('x', 16)}</button>` : ''}</td>
      </tr>`)}`);
    recalc();
  }

  tbody.addEventListener('input', (e) => {
    const tr = e.target.closest('tr');
    const r = rows.find((x) => String(x.key) === tr.dataset.key);
    const f = e.target.dataset.f;
    if (!r || !f) return;
    r[f] = e.target.value;
    if (f === 'productId') {
      const p = products.find((x) => String(x.id) === e.target.value);
      if (p && !r.unitCostUsd) { r.unitCostUsd = String(p.costUsd ?? ''); tr.querySelector('[data-f="unitCostUsd"]').value = r.unitCostUsd; }
    }
    recalc();
  });
  tbody.addEventListener('click', (e) => {
    if (!e.target.closest('[data-remove]')) return;
    const key = e.target.closest('tr').dataset.key;
    rows = rows.filter((x) => String(x.key) !== key);
    drawRows();
  });
  view.querySelector('#add').addEventListener('click', () => {
    rows.push({ key: Date.now(), productId: '', qty: '1', unitCostUsd: '' });
    drawRows();
    tbody.querySelector('tr:last-child select')?.focus();
  });
  view.querySelector('#rate').addEventListener('input', (e) => { rate = e.target.value; recalc(); });
  view.querySelectorAll('[data-extra]').forEach((i) => i.addEventListener('input', () => { extras[i.name] = i.value; recalc(); }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    err.textContent = '';
    const f = formObject(form);
    if (!f.supplier?.trim() || !f.orderDate) { err.textContent = 'Please fill in the required fields.'; return; }
    if (rows.some((r) => !r.productId)) { err.textContent = 'Pick a product on every line, or remove the empty line.'; return; }
    try {
      const res = await api('/shipments', { method: 'POST', body: { ...f, items: items() } });
      toast('Shipment saved', 'ok');
      location.hash = `#/shipments/${res.id}`;
    } catch (ex) { err.textContent = ex.message; }
  });

  drawRows();
}
