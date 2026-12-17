import { api, html, raw, mount, state, money, omr, parseMoney, icon, openModal, toast, receipt, debounce, uid } from '../lib.js';

// Cart lives at module level so navigating to another tab and back keeps the sale open.
const cart = new Map(); // product_id -> qty
let discountPct = 0;

export async function render(view) {
  const [initial, cats] = await Promise.all([api('/products'), api('/categories')]);
  let products = initial;
  let catId = 0;
  let query = '';
  const cap = state.config.max_discount_pct;
  const byId = (id) => products.find((p) => p.id === id);

  const reconcileCart = () => {
    for (const [id, qty] of cart) {
      const p = byId(id);
      if (!p || p.stock < 1) cart.delete(id);
      else if (qty > p.stock) cart.set(id, p.stock);
    }
  };
  reconcileCart();

  mount(view, html`
    <section class="pos">
      <div class="pos-main">
        <header class="page-head">
          <h1>Sell</h1>
          <label class="search">
            ${icon('search', 18)}
            <input id="q" type="search" placeholder="Search items…  press /" aria-label="Search items" autocomplete="off">
          </label>
        </header>
        <div class="chips" id="chips" role="tablist" aria-label="Categories"></div>
        <div class="grid" id="grid"></div>
      </div>
      <aside class="cart" id="cart" aria-label="Current sale"></aside>
      <button class="cart-fab" id="fab" type="button"></button>
    </section>`);

  const $ = (s) => view.querySelector(s);
  const gridEl = $('#grid'), chipsEl = $('#chips'), cartEl = $('#cart'), fabEl = $('#fab'), qEl = $('#q');

  const totals = () => {
    let subtotal = 0, count = 0;
    for (const [id, qty] of cart) { subtotal += byId(id).price * qty; count += qty; }
    const discount = Math.round((subtotal * Math.round(discountPct * 100)) / 10000);
    const total = subtotal - discount;
    const tax = Math.round((total * state.config.tax_bp) / (10000 + state.config.tax_bp));
    return { subtotal, discount, total, tax, count };
  };

  const visible = () => {
    const s = query.trim().toLowerCase();
    return products.filter((p) => (!catId || p.category_id === catId) && (!s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s)));
  };

  function drawChips() {
    mount(chipsEl, html`
      ${[{ id: 0, name: 'All' }, ...cats].map((c) => html`
        <button class="chip ${c.id === catId ? 'on' : ''}" role="tab" aria-selected="${c.id === catId}" data-cat="${c.id}">${c.name}</button>`)}`);
  }

  let gridKey = null; // tiles animate in only when the list itself changes, not on every cart update
  function drawGrid() {
    const list = visible();
    const key = `${catId}|${query}`;
    gridEl.classList.toggle('settled', key === gridKey);
    gridKey = key;
    if (!list.length) { mount(gridEl, html`<div class="empty small"><p>No items match “${query}”.</p></div>`); return; }
    mount(gridEl, html`${list.map((p, i) => {
      const inCart = cart.get(p.id) || 0;
      const out = p.stock < 1;
      const low = !out && p.stock <= p.low_stock;
      return html`
        <button class="tile ${out ? 'out' : ''} ${low ? 'low' : ''}" data-add="${p.id}" ${out ? raw('disabled') : ''}
          style="--i:${Math.min(i, 24)}" aria-label="${p.name}, ${money(p.price)} ${state.config.currency}${out ? ', sold out' : ''}">
          <span class="tile-emoji" aria-hidden="true">${p.emoji || '🛍️'}</span>
          <span class="tile-name">${p.name}</span>
          <span class="tile-price">${money(p.price)}</span>
          ${inCart ? html`<span class="tile-qty">${inCart}</span>` : ''}
          ${out ? html`<span class="tile-flag">Sold out</span>` : low ? html`<span class="tile-flag warn">${p.stock} left</span>` : ''}
        </button>`;
    })}`);
  }

  function drawCart() {
    const t = totals();
    const lines = [...cart].map(([id, qty]) => ({ p: byId(id), qty }));
    const chips = [0, 5, 10, ...(cap > 10 ? [15, 20] : [])];
    mount(cartEl, html`
      <div class="receipt-card">
        <div class="cart-head">
          <h2>Current sale</h2>
          <span class="cart-head-actions">
            ${lines.length ? html`<button class="link" data-clear>Clear</button>` : ''}
            <button class="link cart-hide" data-hide-cart>Back to items</button>
          </span>
        </div>
        <div class="cart-lines">
          ${lines.length ? lines.map(({ p, qty }) => html`
            <div class="cart-line">
              <span class="cl-emoji" aria-hidden="true">${p.emoji || '🛍️'}</span>
              <div class="cl-body">
                <div class="cl-name">${p.name}</div>
                <div class="cl-unit">${money(p.price)} each</div>
              </div>
              <div class="stepper" role="group" aria-label="Quantity of ${p.name}">
                <button data-dec="${p.id}" aria-label="Remove one ${p.name}">${icon('minus', 14)}</button>
                <span aria-live="polite">${qty}</span>
                <button data-inc="${p.id}" aria-label="Add one ${p.name}" ${qty >= p.stock ? raw('disabled') : ''}>${icon('plus', 14)}</button>
              </div>
              <div class="cl-total">${money(p.price * qty)}</div>
            </div>`) : html`
            <div class="cart-empty">
              <div class="cart-empty-ico" aria-hidden="true">🧾</div>
              <p>Tap items to start a sale</p>
            </div>`}
        </div>
        <div class="cart-foot">
          <div class="disc">
            <span class="disc-label">Discount <small>max ${cap}%</small></span>
            <div class="disc-chips">
              ${chips.map((d) => html`<button class="mini ${discountPct === d ? 'on' : ''}" data-disc="${d}">${d}%</button>`)}
              <input class="disc-input" id="disc" type="number" min="0" max="${cap}" step="0.5" value="${discountPct}" aria-label="Discount percent">
            </div>
          </div>
          <div class="tot-row"><span>Subtotal</span><span>${money(t.subtotal)}</span></div>
          ${t.discount ? html`<div class="tot-row disc-row"><span>Discount</span><span>−${money(t.discount)}</span></div>` : ''}
          <div class="tot-row muted"><span>incl. VAT ${state.config.tax_bp / 100}%</span><span>${money(t.tax)}</span></div>
          <div class="tot-row grand"><span>Total</span><span>${omr(t.total)}</span></div>
          <button class="btn primary big full" data-checkout ${t.count ? '' : raw('disabled')}>
            Charge ${t.count ? omr(t.total) : ''}
          </button>
        </div>
      </div>`);
    const t2 = totals();
    mount(fabEl, html`${icon('bag', 20)} <span>${t2.count} item${t2.count === 1 ? '' : 's'}</span> <b>${omr(t2.total)}</b>`);
    fabEl.disabled = false;
  }

  const redraw = () => { drawGrid(); drawCart(); };

  function add(id) {
    const p = byId(id);
    if (!p) return;
    const cur = cart.get(id) || 0;
    if (cur >= p.stock) { toast(`Only ${p.stock} of ${p.name} in stock`, 'error'); return; }
    cart.set(id, cur + 1);
    redraw();
  }

  function setQty(id, qty) {
    if (qty <= 0) cart.delete(id); else cart.set(id, qty);
    redraw();
  }

  async function refreshProducts() {
    products = await api('/products');
    reconcileCart();
    redraw();
  }

  /* ---- events ---- */
  const onClick = (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.add) add(Number(t.dataset.add));
    else if (t.dataset.inc) add(Number(t.dataset.inc));
    else if (t.dataset.dec) { const id = Number(t.dataset.dec); setQty(id, (cart.get(id) || 0) - 1); }
    else if (t.dataset.cat !== undefined) { catId = Number(t.dataset.cat); drawChips(); drawGrid(); }
    else if (t.dataset.disc !== undefined) { discountPct = Number(t.dataset.disc); drawCart(); }
    else if ('clear' in t.dataset) { cart.clear(); discountPct = 0; redraw(); }
    else if ('checkout' in t.dataset) checkout();
    else if ('hideCart' in t.dataset) cartEl.classList.remove('open'); // mobile: close the sale sheet
    else if (t.id === 'fab') cartEl.classList.toggle('open');
  };
  view.addEventListener('click', onClick);
  cartEl.addEventListener('change', (e) => {
    if (e.target.id !== 'disc') return;
    let v = Number(e.target.value);
    if (!Number.isFinite(v) || v < 0) v = 0;
    if (v > cap) { v = cap; toast(`Your role can discount up to ${cap}%`, 'error'); }
    discountPct = Math.round(v * 100) / 100;
    drawCart();
  });
  qEl.addEventListener('input', debounce(() => { query = qEl.value; drawGrid(); }, 80));
  qEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const l = visible().filter((p) => p.stock > 0); if (l.length === 1) { add(l[0].id); qEl.select(); } }
    if (e.key === 'Escape') { qEl.value = ''; query = ''; drawGrid(); qEl.blur(); }
  });
  const onKey = (e) => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('.backdrop')) {
      e.preventDefault(); qEl.focus();
    }
  };
  document.addEventListener('keydown', onKey);

  /* ---- checkout ---- */
  function checkout() {
    const t = totals();
    if (!t.count) return;
    let method = 'cash';
    let tendered = NaN;
    const key = uid(); // reused on retry so a double-click never charges twice
    const ups = [...new Set([1000, 5000, 10000, 20000].map((u) => Math.ceil(t.total / u) * u))].filter((v) => v > t.total);

    const m = openModal(html`
      <form class="pay" novalidate>
        <header class="modal-head"><h2>Take payment</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
        <div class="pay-total"><span>${state.config.currency}</span> ${money(t.total)}</div>
        <div class="seg" role="radiogroup" aria-label="Payment method">
          <button type="button" role="radio" class="on" data-method="cash" aria-checked="true">Cash</button>
          <button type="button" role="radio" data-method="card" aria-checked="false">Card</button>
        </div>
        <div id="cash-box">
          <label>Cash received
            <input id="tender" inputmode="decimal" placeholder="0.000" autocomplete="off" autofocus>
          </label>
          <div class="quick">
            <button type="button" class="mini" data-amt="${t.total}">Exact</button>
            ${ups.map((u) => html`<button type="button" class="mini" data-amt="${u}">${money(u)}</button>`)}
          </div>
          <div class="change" id="change" aria-live="polite"></div>
        </div>
        <div id="card-box" hidden><p class="hint">Charge the card terminal for <b>${omr(t.total)}</b>, then confirm below.</p></div>
        <p class="form-error" id="pay-err" role="alert"></p>
        <button class="btn primary big full" id="confirm" type="submit">Complete sale</button>
      </form>`, { label: 'Take payment' });

    const f = m.el.querySelector('form');
    const tenderEl = f.querySelector('#tender');
    const changeEl = f.querySelector('#change');
    const confirmEl = f.querySelector('#confirm');
    const errEl = f.querySelector('#pay-err');

    function update() {
      f.querySelector('#cash-box').hidden = method !== 'cash';
      f.querySelector('#card-box').hidden = method !== 'card';
      f.querySelectorAll('[data-method]').forEach((b) => {
        b.classList.toggle('on', b.dataset.method === method);
        b.setAttribute('aria-checked', String(b.dataset.method === method));
      });
      if (method === 'cash') {
        tendered = parseMoney(tenderEl.value);
        const short = !Number.isFinite(tendered) || tendered < t.total;
        confirmEl.disabled = short;
        changeEl.className = 'change' + (short ? '' : ' ok');
        changeEl.innerHTML = Number.isFinite(tendered) && tendered >= t.total
          ? `Change due <b>${money(tendered - t.total)}</b>`
          : Number.isFinite(tendered) && tendered > 0 ? `Short by <b>${money(t.total - tendered)}</b>` : '&nbsp;';
      } else confirmEl.disabled = false;
    }
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b?.dataset.method) { method = b.dataset.method; update(); (method === 'cash' ? tenderEl : confirmEl).focus(); }
      if (b?.dataset.amt) { tenderEl.value = (Number(b.dataset.amt) / 1000).toFixed(3); update(); }
    });
    tenderEl.addEventListener('input', update);
    update();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (confirmEl.disabled) return;
      confirmEl.disabled = true;
      confirmEl.textContent = 'Processing…';
      errEl.textContent = '';
      try {
        const order = await api('/orders', {
          method: 'POST',
          body: {
            items: [...cart].map(([product_id, qty]) => ({ product_id, qty })),
            discount_pct: discountPct,
            payment_method: method,
            ...(method === 'cash' ? { tendered } : {}),
            idempotency_key: key,
          },
        });
        m.close();
        cart.clear(); discountPct = 0;
        cartEl.classList.remove('open');
        await refreshProducts().catch(() => redraw());
        showReceipt(order);
      } catch (err) {
        errEl.textContent = err.message;
        confirmEl.textContent = 'Complete sale';
        update();
        if (err.status === 409) refreshProducts().catch(() => {});
      }
    });
  }

  function showReceipt(order) {
    const m = openModal(html`
      <div class="receipt-modal">
        <div class="done-badge no-print">✓ Sale complete${order.payment_method === 'cash' && order.change ? html` · Change <b>${omr(order.change)}</b>` : ''}</div>
        ${receipt(order)}
        <div class="modal-actions no-print">
          <button class="btn" id="print">${icon('print', 18)} Print receipt</button>
          <button class="btn primary" data-close autofocus>New sale</button>
        </div>
      </div>`, { label: 'Receipt' });
    m.el.querySelector('#print').addEventListener('click', () => window.print());
  }

  drawChips();
  redraw();
  return () => {
    view.removeEventListener('click', onClick);
    document.removeEventListener('keydown', onKey);
  };
}
