import { api, html, raw, mount, state, can, money, parseMoney, icon, openModal, toast, debounce } from '../lib.js';

export async function render(view) {
  const owner = can('products.write');
  const showCost = can('products.cost');
  const cats = await api('/categories');
  let products = [];
  let q = '';
  let catId = 0;

  mount(view, html`
    <section class="page">
      <header class="page-head">
        <div><h1>Inventory</h1><p class="sub">${owner ? 'Manage items, prices and stock' : 'Current items and stock levels (read-only)'}</p></div>
        <div class="filters">
          <label class="search">${icon('search', 18)}<input id="q" type="search" placeholder="Search name or SKU" aria-label="Search" autocomplete="off"></label>
          <select id="cat" aria-label="Category"><option value="0">All categories</option>${cats.map((c) => html`<option value="${c.id}">${c.name}</option>`)}</select>
          ${owner ? html`<button class="btn primary" id="new">${icon('plus', 18)} New item</button>` : ''}
        </div>
      </header>
      <div class="card table-wrap"><div id="list"></div></div>
    </section>`);
  const listEl = view.querySelector('#list');

  async function load() {
    products = await api('/products' + (owner ? '?all=1' : ''));
    draw();
  }

  const stockPill = (p) => p.stock < 1 ? html`<span class="pill st-out">Out</span>`
    : p.stock <= p.low_stock ? html`<span class="pill st-low">${p.stock} · low</span>` : html`<span class="pill st-ok">${p.stock}</span>`;

  function draw() {
    const s = q.trim().toLowerCase();
    const list = products.filter((p) => (!catId || p.category_id === catId) && (!s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s)));
    if (!list.length) { mount(listEl, html`<div class="empty small"><p>No items found.</p></div>`); return; }
    const cur = state.config.currency;
    mount(listEl, html`
      <table class="tbl">
        <thead><tr><th>Item</th><th>SKU</th><th>Category</th><th class="num">Price (${cur})</th>
          ${showCost ? html`<th class="num">Cost</th><th class="num">Margin</th>` : ''}
          <th>Stock</th>${owner ? html`<th class="num">Actions</th>` : ''}</tr></thead>
        <tbody>
          ${list.map((p) => html`
            <tr class="${p.active ? '' : 'inactive'}">
              <td><span class="emo" aria-hidden="true">${p.emoji || '🛍️'}</span> <span class="strong">${p.name}</span>${p.active ? '' : html` <span class="pill st-out">hidden</span>`}</td>
              <td class="mono muted">${p.sku}</td>
              <td>${p.category}</td>
              <td class="num mono">${money(p.price)}</td>
              ${showCost ? html`<td class="num mono muted">${money(p.cost)}</td>
                <td class="num mono">${p.price ? Math.round(((p.price - p.cost) / p.price) * 100) : 0}%</td>` : ''}
              <td>${stockPill(p)}</td>
              ${owner ? html`<td class="num actions">
                <button class="mini" data-stock="${p.id}">± Stock</button>
                <button class="mini" data-edit="${p.id}">Edit</button></td>` : ''}
            </tr>`)}
        </tbody>
      </table>`);
  }

  const field = (label, inner) => html`<label>${label}${inner}</label>`;

  function productForm(p) {
    const editing = !!p;
    const m = openModal(html`
      <form class="stack" novalidate>
        <header class="modal-head"><h2>${editing ? 'Edit item' : 'New item'}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
        <div class="two">
          ${field('Name', html`<input name="name" maxlength="60" required autofocus value="${p?.name ?? ''}">`)}
          ${field('Emoji', html`<input name="emoji" maxlength="4" value="${p?.emoji ?? ''}" placeholder="☕">`)}
        </div>
        <div class="two">
          ${field('SKU', html`<input name="sku" maxlength="24" required value="${p?.sku ?? ''}" style="text-transform:uppercase">`)}
          ${field('Category', html`<select name="category_id">${cats.map((c) => html`<option value="${c.id}" ${p?.category_id === c.id ? raw('selected') : ''}>${c.name}</option>`)}</select>`)}
        </div>
        <div class="two">
          ${field(`Price (${state.config.currency}, VAT incl.)`, html`<input name="price" inputmode="decimal" required value="${p ? (p.price / 1000).toFixed(3) : ''}" placeholder="0.000">`)}
          ${field('Cost', html`<input name="cost" inputmode="decimal" value="${p ? (p.cost / 1000).toFixed(3) : ''}" placeholder="0.000">`)}
        </div>
        <div class="two">
          ${editing ? '' : field('Opening stock', html`<input name="stock" type="number" min="0" value="0">`)}
          ${field('Low-stock alert at', html`<input name="low_stock" type="number" min="0" value="${p?.low_stock ?? 5}">`)}
        </div>
        ${editing ? html`<label class="check"><input type="checkbox" name="active" ${p.active ? raw('checked') : ''}> Available to sell</label>` : ''}
        <p class="form-error" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">${editing ? 'Save changes' : 'Add item'}</button></div>
      </form>`, { label: editing ? 'Edit item' : 'New item' });
    const f = m.el.querySelector('form');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const price = parseMoney(f.price.value), cost = f.cost.value.trim() === '' ? 0 : parseMoney(f.cost.value);
      const err = f.querySelector('.form-error');
      if (!Number.isFinite(price) || !Number.isFinite(cost)) { err.textContent = 'Enter prices like 1.500'; return; }
      const body = {
        name: f.name.value, emoji: f.emoji.value, sku: f.sku.value, category_id: Number(f.category_id.value),
        price, cost, low_stock: Number(f.low_stock.value),
        ...(editing ? { active: f.active.checked } : { stock: Number(f.stock.value) }),
      };
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await api(editing ? `/products/${p.id}` : '/products', { method: editing ? 'PATCH' : 'POST', body });
        m.close(); toast(editing ? 'Item updated' : 'Item added', 'ok'); load();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    });
  }

  function stockForm(p) {
    const m = openModal(html`
      <form class="stack" novalidate>
        <header class="modal-head"><h2>Adjust stock</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
        <p><span class="emo">${p.emoji}</span> <b>${p.name}</b> · ${p.stock} in stock</p>
        <div class="quick">
          ${[6, 12, 24, 50].map((n) => html`<button type="button" class="mini" data-delta="${n}">+${n}</button>`)}
          ${[-1, -5].map((n) => html`<button type="button" class="mini" data-delta="${n}">${n}</button>`)}
        </div>
        ${field('Change (use a minus to remove stock)', html`<input name="delta" type="number" step="1" required autofocus placeholder="+12">`)}
        ${field('Reason (optional)', html`<input name="reason" maxlength="100" placeholder="Delivery, wastage, count correction…">`)}
        <p class="form-error" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">Apply</button></div>
      </form>`, { label: 'Adjust stock' });
    const f = m.el.querySelector('form');
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-delta]'); if (b) f.delta.value = b.dataset.delta; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const delta = Number(f.delta.value);
      const err = f.querySelector('.form-error');
      if (!Number.isInteger(delta) || delta === 0) { err.textContent = 'Enter a whole number, not zero'; return; }
      try {
        const r = await api(`/products/${p.id}/stock`, { method: 'POST', body: { delta, reason: f.reason.value } });
        m.close(); toast(`${r.name}: now ${r.stock} in stock`, 'ok'); load();
      } catch (ex) { err.textContent = ex.message; }
    });
  }

  view.querySelector('#q').addEventListener('input', debounce((e) => { q = e.target.value; draw(); }, 100));
  view.querySelector('#cat').addEventListener('change', (e) => { catId = Number(e.target.value); draw(); });
  view.querySelector('#new')?.addEventListener('click', () => productForm(null));
  listEl.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.edit) productForm(products.find((p) => p.id === Number(b.dataset.edit)));
    if (b.dataset.stock) stockForm(products.find((p) => p.id === Number(b.dataset.stock)));
  });
  await load();
}
