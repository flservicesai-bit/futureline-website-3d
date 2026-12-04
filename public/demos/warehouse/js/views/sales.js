import {
  api, html, raw, mount, can, state, omr, money, num, toNum, fmtDate, todayLocal, T, badge, toast, icon,
  confirmDialog, formObject, pageHeader, card, empty,
} from '../lib.js';

const COUNTRIES = ['OM', 'AE', 'SA', 'QA', 'BH', 'KW', 'OTHER'];
const CHANNELS = ['store', 'instagram', 'whatsapp', 'website', 'wholesale', 'other'];

/* ------------------------------------------------------------------ list */
export async function renderList(view, { query }) {
  const country = COUNTRIES.includes(query.get('country')) ? query.get('country') : '';
  const rows = await api(`/sales${country ? `?country=${country}` : ''}`);
  const profit = can('profit.read');
  const totalRevenue = rows.reduce((a, s) => a + s.total, 0);
  const totalProfit = profit ? rows.reduce((a, s) => a + s.profit, 0) : 0;

  mount(view, html`
    ${pageHeader({
      title: 'Sales', subtitle: 'Every sale reduces stock automatically',
      actions: can('sales.write') ? html`<a class="btn primary" href="#/sales/new">+ New sale</a>` : null,
    })}
    <div class="chips" aria-label="Filter by country">
      ${['', ...COUNTRIES].map((c) => html`<a class="chip ${country === c ? 'on' : ''}" href="${c ? `#/sales?country=${c}` : '#/sales'}" ${country === c ? raw('aria-current="true"') : ''}>${c ? T.countries[c] : 'All'}</a>`)}
    </div>
    ${card({
      bodyCls: 'table-wrap',
      body: rows.length ? html`
        <table class="tbl">
          <thead><tr><th>Invoice</th><th class="hide-sm">Date</th><th>Customer</th><th class="hide-md">Channel</th><th class="num hide-md">Qty</th><th class="num">Total</th>${profit ? html`<th class="num">Profit</th>` : ''}</tr></thead>
          <tbody>${rows.map((s) => html`
            <tr>
              <td><a class="link" href="#/sales/${s.id}">${s.ref}</a></td>
              <td class="hide-sm muted nowrap">${fmtDate(s.date)}</td>
              <td>${s.customerName || 'Walk-in customer'}<div class="meta">${T.countries[s.country]}${s.city ? ` · ${s.city}` : ''}</div></td>
              <td class="hide-md">${badge('gray', T.channels[s.channel])}</td>
              <td class="num hide-md">${num(s.units)}</td>
              <td class="num strong">${money(s.total)}</td>
              ${profit ? html`<td class="num pos">${money(s.profit)}</td>` : ''}
            </tr>`)}</tbody>
          <tfoot><tr>
            <td class="strong nowrap">Total (${rows.length})</td><td class="hide-sm"></td><td></td><td class="hide-md"></td><td class="hide-md"></td>
            <td class="num strong">${omr(totalRevenue)}</td>${profit ? html`<td class="num strong pos">${omr(totalProfit)}</td>` : ''}
          </tr></tfoot>
        </table>` : empty('No sales yet.'),
    })}`);
}

/* ------------------------------------------------------------------ invoice */
export async function renderDetail(view, { id }) {
  const { sale: s, items } = await api(`/sales/${id}`);
  const cfg = state.config;

  mount(view, html`
    <div class="narrow">
      ${pageHeader({
        back: { href: '#/sales', label: 'Sales' }, title: s.ref,
        actions: html`<button class="btn secondary" id="print" type="button">Print</button>
          ${can('sales.delete') ? html`<button class="btn danger" id="void" type="button">Delete sale</button>` : ''}`,
      })}
      <section class="card invoice" id="print-root">
        <div class="inv-head">
          <div class="inv-brand">
            <svg viewBox="0 0 32 32" width="40" height="40" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1a4775"/><path d="M6 23 13.5 10l4.5 7.5 2.5-4L26 23H6Z" fill="#fff"/></svg>
            <div><b>${cfg.company}</b><small>Camping &amp; outdoor gear</small></div>
          </div>
          <div class="inv-ref"><p class="eyebrow">Invoice</p><p class="big">${s.ref}</p><p class="muted">${fmtDate(s.date)}</p></div>
        </div>
        <div class="inv-parties">
          <div><p class="eyebrow">Customer</p><p class="strong">${s.customerName || 'Walk-in customer'}</p>
            ${s.customerPhone ? html`<p class="muted">${s.customerPhone}</p>` : ''}
            <p class="muted">${s.city ? `${s.city}, ` : ''}${T.countries[s.country]}</p></div>
          <div class="end"><p class="eyebrow">Channel</p><p class="strong">${T.channels[s.channel]}</p></div>
        </div>
        <div class="table-wrap"><table class="tbl plain">
          <thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Unit price (OMR)</th><th class="num">Total</th></tr></thead>
          <tbody>${items.map((i) => html`
            <tr>
              <td>${i.archived ? html`<span class="strong">${i.name}</span>` : html`<a class="strong plain-link" href="#/products/${i.productId}">${i.name}</a>`}<div class="meta">${i.sku}</div></td>
              <td class="num">${i.qty}</td>
              <td class="num">${money(i.unitPriceOmr)}</td>
              <td class="num strong">${money(i.qty * i.unitPriceOmr)}</td>
            </tr>`)}</tbody>
        </table></div>
        <dl class="totals">
          <div><dt>Subtotal</dt><dd>${omr(s.subtotal)}</dd></div>
          ${s.discountOmr > 0 ? html`<div><dt>Discount</dt><dd>−${omr(s.discountOmr)}</dd></div>` : ''}
          ${s.deliveryOmr > 0 ? html`<div><dt>Delivery charge</dt><dd>+${omr(s.deliveryOmr)}</dd></div>` : ''}
          <div class="grand"><dt>Total</dt><dd>${omr(s.total)}</dd></div>
        </dl>
        ${s.notes ? html`<p class="note">${s.notes}</p>` : ''}
        <p class="inv-foot">${cfg.company} · ${cfg.location} · Thank you for your business</p>
      </section>
      ${s.profit != null ? html`<p class="hint no-print mt">Profit: <b class="pos">${omr(s.profit)}</b></p>` : ''}
    </div>`);

  view.querySelector('#print').addEventListener('click', () => window.print());
  view.querySelector('#void')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: `Delete ${s.ref}?`, body: 'Delete this sale and put the items back into stock?', ok: 'Delete sale', tone: 'danger-solid' });
    if (!ok) return;
    try {
      await api(`/sales/${id}`, { method: 'DELETE' });
      toast(`${s.ref} deleted, items back in stock`, 'ok');
      location.hash = '#/sales';
    } catch (ex) { toast(ex.message, 'error'); }
  });
}

/* ------------------------------------------------------------------ new */
export async function renderNew(view) {
  const products = await api('/picker');
  let rows = [{ key: 1, productId: '', qty: '1', unitPriceOmr: '' }];
  let discount = '';
  let delivery = '';

  const options = (sel) => html`<option value="">Select a product…</option>
    ${['gear', 'accessory'].map((t) => html`<optgroup label="${T.typesPlural[t]}">${products.filter((p) => p.type === t).map((p) =>
      html`<option value="${p.id}" ${String(p.id) === String(sel) ? raw('selected') : ''} ${p.onHand <= 0 ? raw('disabled') : ''}>${p.sku} — ${p.name} (${p.onHand})</option>`)}</optgroup>`)}`;

  mount(view, html`
    ${pageHeader({ back: { href: '#/sales', label: 'Sales' }, title: 'New sale', subtitle: 'Stock goes down as soon as you save. You can’t sell more than you have.' })}
    <form id="xform" class="form-cards" novalidate>
      ${card({
        body: html`<div class="fgrid three">
          <label>Date *<input name="date" type="date" required value="${todayLocal()}"></label>
          <label>Customer name<input name="customerName" maxlength="80" placeholder="Walk-in customer"></label>
          <label>Phone<input name="customerPhone" type="tel" maxlength="30" placeholder="optional"></label>
          <label>Country<select name="country">${COUNTRIES.map((c) => html`<option value="${c}" ${c === 'OM' ? raw('selected') : ''}>${T.countries[c]}</option>`)}</select></label>
          <label>City<input name="city" maxlength="60"></label>
          <label>Channel<select name="channel">${CHANNELS.map((c) => html`<option value="${c}">${T.channels[c]}</option>`)}</select></label>
        </div>`,
      })}
      <section class="card">
        <header class="card-h"><h2>Items</h2></header>
        <div class="table-wrap"><table class="tbl lines">
          <thead><tr><th class="w-prod">Product</th><th class="w-qty">Qty</th><th class="w-price">Unit price (OMR)</th><th class="num">Total</th><th></th></tr></thead>
          <tbody id="lines"></tbody>
        </table></div>
        <div class="card-f"><button class="btn secondary" type="button" id="add">+ Add item</button></div>
      </section>
      ${card({
        body: html`<div class="grid-2 tight">
          <div class="form-stack">
            <div class="fgrid">
              <label>Discount (OMR)<input name="discountOmr" id="disc" type="number" min="0" step="0.001"></label>
              <label>Delivery charge (OMR)<input name="deliveryOmr" id="deliv" type="number" min="0" step="0.001"></label>
            </div>
            <label>Notes<textarea name="notes" rows="2" maxlength="500"></textarea></label>
          </div>
          <dl class="totals" id="totals"></dl>
        </div>`,
      })}
      <p class="form-error" role="alert"></p>
      <div class="form-actions"><button class="btn primary" type="submit">Save</button><a class="btn secondary" href="#/sales">Cancel</a></div>
    </form>`);

  const form = view.querySelector('#xform');
  const tbody = view.querySelector('#lines');
  const items = () => rows.map((r) => ({ productId: Number(r.productId), qty: toNum(r.qty), unitPriceOmr: toNum(r.unitPriceOmr) }));

  function recalc() {
    const its = items();
    // Total wanted per product, so two lines of the same item are checked together (as the server does).
    const wanted = new Map();
    its.forEach((i) => { if (i.productId) wanted.set(i.productId, (wanted.get(i.productId) || 0) + i.qty); });
    rows.forEach((r, idx) => {
      const tr = tbody.querySelector(`[data-key="${r.key}"]`);
      const p = products.find((x) => String(x.id) === String(r.productId));
      const avail = tr.querySelector('.avail');
      if (p) {
        const over = (wanted.get(p.id) || 0) > p.onHand;
        avail.textContent = `${p.onHand} available`;
        avail.classList.toggle('over', over);
      } else avail.textContent = '';
      tr.querySelector('.line').textContent = money(its[idx].qty * its[idx].unitPriceOmr);
    });
    const sub = its.reduce((a, i) => a + i.qty * i.unitPriceOmr, 0);
    mount(view.querySelector('#totals'), html`
      <div><dt>Subtotal</dt><dd>${omr(sub)}</dd></div>
      <div><dt>Discount</dt><dd>−${money(toNum(discount))}</dd></div>
      <div><dt>Delivery charge</dt><dd>+${money(toNum(delivery))}</dd></div>
      <div class="grand"><dt>Total</dt><dd>${omr(sub - toNum(discount) + toNum(delivery))}</dd></div>`);
  }

  function drawRows() {
    mount(tbody, html`${rows.map((r) => html`
      <tr data-key="${r.key}">
        <td data-label="Product"><select data-f="productId" aria-label="Product" required>${options(r.productId)}</select><p class="avail"></p></td>
        <td data-label="Qty"><input data-f="qty" type="number" min="1" step="1" value="${r.qty}" aria-label="Quantity" required></td>
        <td data-label="Unit price (OMR)"><input data-f="unitPriceOmr" type="number" min="0" step="0.001" value="${r.unitPriceOmr}" aria-label="Unit price in OMR" required></td>
        <td class="num strong line" data-label="Total"></td>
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
      r.unitPriceOmr = p ? String(p.priceOmr) : '';
      tr.querySelector('[data-f="unitPriceOmr"]').value = r.unitPriceOmr;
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
    rows.push({ key: Date.now(), productId: '', qty: '1', unitPriceOmr: '' });
    drawRows();
    tbody.querySelector('tr:last-child select')?.focus();
  });
  view.querySelector('#disc').addEventListener('input', (e) => { discount = e.target.value; recalc(); });
  view.querySelector('#deliv').addEventListener('input', (e) => { delivery = e.target.value; recalc(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = form.querySelector('.form-error');
    err.textContent = '';
    const f = formObject(form);
    if (!f.date) { err.textContent = 'Please fill in the required fields.'; return; }
    if (rows.some((r) => !r.productId)) { err.textContent = 'Pick a product on every line, or remove the empty line.'; return; }
    try {
      const res = await api('/sales', { method: 'POST', body: { ...f, items: items() } });
      toast('Sale saved, stock updated', 'ok');
      location.hash = `#/sales/${res.id}`;
    } catch (ex) { err.textContent = ex.message; }
  });

  drawRows();
}
