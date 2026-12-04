import {
  api, html, raw, mount, can, omr, usd, num, pct, money, fmtDate, T, badge, stockBadge, thumb, toast,
  confirmDialog, formObject, pageHeader, stat, card, empty,
} from '../lib.js';

const GEAR = ['tent', 'cooler', 'grill', 'furniture', 'sleeping', 'shade'];
const ACC = ['lighting', 'tent_acc', 'cooking', 'water', 'bags', 'other'];

/* ------------------------------------------------------------------ list */
export async function renderList(view, { query }) {
  const q = query.get('q') || '';
  const type = ['gear', 'accessory'].includes(query.get('type')) ? query.get('type') : '';
  const low = query.get('low') === '1';
  const rows = await api(`/products?${new URLSearchParams({ q, type, low: low ? '1' : '' })}`);
  const costs = can('costs.read');

  const href = (t) => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (t) p.set('type', t);
    if (low) p.set('low', '1');
    const s = p.toString();
    return s ? `#/products?${s}` : '#/products';
  };
  const actions = [];
  if (can('export')) actions.push(html`<button class="btn secondary" id="export" type="button">Export CSV</button>`);
  if (can('products.write')) actions.push(html`<a class="btn primary" href="#/products/new">+ Add product</a>`);

  mount(view, html`
    ${pageHeader({ title: 'Products', subtitle: 'Camping gear and accessories you stock', actions: actions.length ? actions : null })}
    <div class="toolbar">
      <div class="tabs" role="tablist" aria-label="Product type">
        ${[['', 'All'], ['gear', T.typesPlural.gear], ['accessory', T.typesPlural.accessory]].map(([v, l]) => html`
          <a role="tab" aria-selected="${type === v}" class="${type === v ? 'on' : ''}" href="${href(v)}">${l}</a>`)}
      </div>
      <form class="search-form" id="search" role="search">
        <input name="q" value="${q}" placeholder="Search name, SKU, colour…" aria-label="Search products">
        <label class="check"><input type="checkbox" name="low" value="1" ${low ? raw('checked') : ''}> Low stock only</label>
        <button class="btn secondary" type="submit">Search</button>
      </form>
    </div>
    ${card({
      bodyCls: 'table-wrap',
      body: rows.length ? html`
        <table class="tbl">
          <thead><tr>
            <th>Product</th><th class="hide-sm">Category</th><th class="num">On hand</th><th class="num hide-md">Incoming</th>
            ${costs ? html`<th class="num hide-md">Landed cost (OMR)</th>` : ''}
            <th class="num"><span class="hide-sm">Selling price (OMR)</span><span class="show-sm">Price</span></th>
            ${costs ? html`<th class="num hide-lg">Margin</th>` : ''}
          </tr></thead>
          <tbody>${rows.map((p) => html`
            <tr>
              <td><a class="prod" href="#/products/${p.id}">${thumb(p)}<span><span class="link block">${p.name}</span><span class="meta">${p.sku}${p.color ? html`<span class="hide-sm"> · ${p.color}</span>` : ''}</span></span></a></td>
              <td class="hide-sm">${badge(p.type === 'gear' ? 'sea' : 'gray', T.categories[p.category])}</td>
              <td class="num"><span class="onhand">${stockBadge(p)}<b>${num(p.onHand)}</b></span></td>
              <td class="num hide-md muted">${p.incoming > 0 ? num(p.incoming) : '—'}</td>
              ${costs ? html`<td class="num hide-md muted">${money(p.avgCostOmr)}</td>` : ''}
              <td class="num strong">${money(p.priceOmr)}</td>
              ${costs ? html`<td class="num hide-lg muted">${pct(p.priceOmr > 0 ? (p.priceOmr - p.avgCostOmr) / p.priceOmr : NaN)}</td>` : ''}
            </tr>`)}</tbody>
        </table>` : empty('Nothing here yet.'),
    })}`);

  view.querySelector('#search').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = formObject(e.target);
    const p = new URLSearchParams();
    if (f.q?.trim()) p.set('q', f.q.trim());
    if (type) p.set('type', type);
    if (f.low) p.set('low', '1');
    location.hash = p.toString() ? `#/products?${p}` : '#/products';
  });
  view.querySelector('#export')?.addEventListener('click', async () => {
    const { csv, filename } = await api('/export/products');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${rows.length ? 'products' : 'an empty list'} to ${filename}`, 'ok');
  });
}

/* ------------------------------------------------------------------ detail */
export async function renderDetail(view, { id }) {
  const { product: p, movements } = await api(`/products/${id}`);
  const costs = can('costs.read');
  const margin = costs && p.priceOmr > 0 ? (p.priceOmr - p.avgCostOmr) / p.priceOmr : NaN;
  const specs = [
    ['SKU / code', p.sku], ['Category', T.categories[p.category]], ['Colour', p.color], ['Supplier / factory', p.supplier],
    costs ? ['Factory price (USD)', p.costUsd ? usd(p.costUsd) : ''] : null,
    ['Reorder level', String(p.reorderLevel)],
    ...(p.type === 'gear' ? [['Size', p.size], ['Weight (kg)', p.weightKg != null ? String(p.weightKg) : '']] : []),
  ].filter((x) => x && x[1]);

  const actions = can('products.write') ? html`
    <a class="btn secondary" href="#/products/${p.id}/edit">Edit</a>
    <button class="btn danger" id="del" type="button">Delete</button>` : null;

  const tiles = [stat({ tone: 'sea', label: 'On hand', value: num(p.onHand) }), stat({ label: 'Incoming', value: num(p.incoming) })];
  if (costs) tiles.push(stat({ label: 'Landed cost (OMR)', value: omr(p.avgCostOmr), sub: 'weighted average' }));
  tiles.push(stat({ label: 'Selling price (OMR)', value: omr(p.priceOmr), sub: costs ? `Margin: ${pct(margin)}` : null }));
  if (!costs) tiles.push(stat({ label: 'Reorder level', value: num(p.reorderLevel) }));

  const kindTone = { sale: 'blue', receive: 'green', adjust: 'orange', opening: 'gray' };

  mount(view, html`
    ${pageHeader({
      back: { href: '#/products', label: 'Products' },
      title: html`<span class="title-row">${p.name} ${badge(p.type === 'gear' ? 'sea' : 'gray', T.types[p.type])} ${stockBadge(p)}</span>`,
      actions,
    })}
    <div class="stats">${tiles}</div>
    <div class="grid-3">
      <div class="stack">
        ${card({
          title: 'Details',
          body: html`<dl class="dl">${specs.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
            ${p.notes ? html`<p class="note">${p.notes}</p>` : ''}`,
        })}
        ${can('stock.adjust') ? card({
          title: 'Adjust stock',
          body: html`
            <p class="hint">Use for counts, damage or samples. Use a minus number to remove stock.</p>
            <form id="adjust" class="form-stack">
              <label>Change (+/−)<input name="qty" type="number" step="1" required placeholder="-1" inputmode="numeric"></label>
              <label>Reason<input name="note" maxlength="120" placeholder="e.g. Monthly count"></label>
              <p class="form-error" role="alert"></p>
              <button class="btn secondary full" type="submit">Apply</button>
            </form>`,
        }) : ''}
      </div>
      ${card({
        title: 'Stock history', cls: 'span-2', bodyCls: 'table-wrap',
        body: movements.length ? html`
          <table class="tbl">
            <thead><tr><th>Date</th><th>Type</th><th class="num">Qty</th>${costs ? html`<th class="num hide-sm">Landed cost (OMR)</th>` : ''}<th>Notes</th></tr></thead>
            <tbody>${movements.map((m) => html`
              <tr>
                <td class="muted nowrap">${fmtDate(m.createdAt)}</td>
                <td>${badge(kindTone[m.kind], T.movementKinds[m.kind])}</td>
                <td class="num strong ${m.qty < 0 ? 'neg' : 'pos'}">${m.qty > 0 ? `+${m.qty}` : m.qty}</td>
                ${costs ? html`<td class="num muted hide-sm">${m.unitCostOmr != null ? money(m.unitCostOmr) : '—'}</td>` : ''}
                <td class="muted">
                  ${m.shipmentRef ? (m.shipmentId ? html`<a class="link" href="#/shipments/${m.shipmentId}">${m.shipmentRef}</a>` : m.shipmentRef) : ''}
                  ${m.saleRef ? (m.saleId ? html`<a class="link" href="#/sales/${m.saleId}">${m.saleRef}</a>` : m.saleRef) : ''}
                  ${m.note ? html`<span class="${m.shipmentRef || m.saleRef ? 'ms' : ''}">${m.note}</span>` : ''}
                </td>
              </tr>`)}</tbody>
          </table>` : empty('Nothing here yet.'),
      })}
    </div>`);

  view.querySelector('#del')?.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: `Delete ${p.name}?`, body: 'It disappears from the product list. Its stock history and old invoices are kept.', ok: 'Delete', tone: 'danger-solid' });
    if (!ok) return;
    try {
      await api(`/products/${p.id}`, { method: 'DELETE' });
      toast('Product deleted', 'ok');
      location.hash = '#/products';
    } catch (e) { toast(e.message, 'error'); }
  });

  const form = view.querySelector('#adjust');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formObject(form);
    const err = form.querySelector('.form-error');
    err.textContent = '';
    try {
      const after = await api(`/products/${p.id}/adjust`, { method: 'POST', body: { qty: Number(f.qty), note: f.note } });
      toast(`Stock updated: ${p.name} now ${after.onHand}`, 'ok');
      await renderDetail(view, { id });
    } catch (ex) { err.textContent = ex.message; }
  });
}

/* ------------------------------------------------------------------ add / edit */
export async function renderForm(view, { id }) {
  const editing = id != null;
  const p = editing ? (await api(`/products/${id}`)).product : { type: 'gear', category: 'tent', reorderLevel: 5 };
  let type = p.type;

  const catOptions = (t, sel) => (t === 'gear' ? GEAR : ACC).map((c) => html`<option value="${c}" ${c === sel ? raw('selected') : ''}>${T.categories[c]}</option>`);

  mount(view, html`
    ${pageHeader({
      back: editing ? { href: `#/products/${id}`, label: p.name } : { href: '#/products', label: 'Products' },
      title: editing ? 'Edit product' : 'New product',
    })}
    <form id="pform" class="form-cards" novalidate>
      ${card({
        body: html`
          <div class="seg" role="radiogroup" aria-label="Type">
            ${['gear', 'accessory'].map((t) => html`<label class="${type === t ? 'on' : ''}"><input type="radio" name="type" value="${t}" ${type === t ? raw('checked') : ''}> ${T.types[t]}</label>`)}
          </div>
          <div class="fgrid">
            <label class="span-2">Name *<input name="name" required maxlength="80" value="${p.name || ''}" placeholder="e.g. Ridge 3-Person Tent"></label>
            <label>SKU / code *<input name="sku" required maxlength="24" value="${p.sku || ''}" class="upper" placeholder="TH-…"></label>
            <label>Category<select name="category" id="cat">${catOptions(type, p.category)}</select></label>
            <label>Colour<input name="color" maxlength="30" value="${p.color || ''}"></label>
            <label>Supplier / factory<input name="supplier" maxlength="80" value="${p.supplier || ''}"></label>
          </div>`,
      })}
      ${card({
        title: 'Prices',
        body: html`
          <div class="fgrid three">
            <label>Factory price (USD)<input name="costUsd" type="number" min="0" step="0.01" value="${p.costUsd ?? ''}" inputmode="decimal"></label>
            <label>Selling price (OMR) *<input name="priceOmr" type="number" min="0" step="0.001" required value="${p.priceOmr ?? ''}" inputmode="decimal"></label>
            <label>Reorder level<input name="reorderLevel" type="number" min="0" step="1" value="${p.reorderLevel ?? 0}"><small>Warn me when stock falls to this number</small></label>
            ${editing && can('costs.read') ? html`<label>Landed cost (OMR)<input name="avgCostOmr" type="number" min="0" step="0.001" value="${p.avgCostOmr != null ? p.avgCostOmr.toFixed(3) : ''}"><small>Updated automatically when a shipment is received</small></label>` : ''}
          </div>`,
      })}
      <section class="card" id="specs" ${type === 'gear' ? '' : raw('hidden')}>
        <header class="card-h"><h2>Gear specs</h2></header>
        <div class="pad"><div class="fgrid">
          <label>Size<input name="size" maxlength="40" value="${p.size || ''}" placeholder="e.g. 240 × 240 × 150 cm"></label>
          <label>Weight (kg)<input name="weightKg" type="number" min="0" step="0.1" value="${p.weightKg ?? ''}"></label>
        </div></div>
      </section>
      ${!editing ? card({
        title: 'Opening stock',
        body: html`
          <p class="hint">Only for stock you already have. New stock should come in through a shipment.</p>
          <div class="fgrid">
            <label>Units you have now<input name="openingQty" type="number" min="0" step="1" value="0"></label>
            <label>Landed cost per unit (OMR)<input name="openingCost" type="number" min="0" step="0.001" placeholder="factory price × rate"></label>
          </div>`,
      }) : ''}
      ${card({ body: html`<label>Notes<textarea name="notes" rows="2" maxlength="500">${p.notes || ''}</textarea></label>` })}
      <p class="form-error" role="alert"></p>
      <div class="form-actions">
        <button class="btn primary" type="submit">Save</button>
        <a class="btn secondary" href="${editing ? `#/products/${id}` : '#/products'}">Cancel</a>
      </div>
    </form>`);

  const form = view.querySelector('#pform');
  form.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', () => {
    type = r.value;
    form.querySelectorAll('.seg label').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
    view.querySelector('#cat').innerHTML = catOptions(type, null).map(String).join('');
    view.querySelector('#specs').hidden = type !== 'gear';
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formObject(form);
    const err = form.querySelector('.form-error');
    err.textContent = '';
    if (!f.name?.trim() || !f.sku?.trim() || f.priceOmr === '') { err.textContent = 'Please fill in the required fields.'; return; }
    try {
      const res = editing
        ? await api(`/products/${id}`, { method: 'PATCH', body: f })
        : await api('/products', { method: 'POST', body: f });
      toast(editing ? 'Product saved' : 'Product added', 'ok');
      location.hash = `#/products/${res.id}`;
    } catch (ex) { err.textContent = ex.message; }
  });
}
