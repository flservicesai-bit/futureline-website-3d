import { api, html, raw, mount, state, can, money, omr, orderNo, fmtDate, icon, openModal, toast, receipt, debounce } from '../lib.js';

const PAGE = 30;

export async function render(view) {
  const mine = !can('orders.read'); // cashiers only ever see their own sales
  let status = '';
  let q = '';
  let rows = [];
  let total = 0;

  mount(view, html`
    <section class="page">
      <header class="page-head">
        <div>
          <h1>${mine ? 'My orders' : 'Orders'}</h1>
          <p class="sub">${mine ? 'Sales you rang up' : 'Every sale across all registers'}</p>
        </div>
        <div class="filters">
          <label class="search">${icon('search', 18)}<input id="q" type="search" inputmode="numeric" placeholder="Order number" aria-label="Search by order number" autocomplete="off"></label>
          <select id="status" aria-label="Filter by status">
            <option value="">All statuses</option><option value="completed">Completed</option><option value="refunded">Refunded</option>
          </select>
        </div>
      </header>
      <div class="card table-wrap"><div id="list"></div></div>
      <div class="more"><button class="btn" id="more" hidden>Load more</button></div>
    </section>`);
  const listEl = view.querySelector('#list'), moreEl = view.querySelector('#more');

  async function load(reset) {
    if (reset) rows = [];
    const qs = new URLSearchParams({ limit: PAGE, offset: rows.length });
    if (status) qs.set('status', status);
    if (q) qs.set('q', q);
    const res = await api('/orders?' + qs);
    rows = rows.concat(res.orders);
    total = res.total;
    draw();
  }

  function draw() {
    moreEl.hidden = rows.length >= total;
    if (!rows.length) { mount(listEl, html`<div class="empty small"><p>No orders found.</p></div>`); return; }
    mount(listEl, html`
      <table class="tbl clickable">
        <thead><tr><th>Order</th><th>Time</th>${mine ? '' : html`<th>Cashier</th>`}<th class="num">Items</th><th>Payment</th><th class="num">Total (${state.config.currency})</th><th>Status</th></tr></thead>
        <tbody>
          ${rows.map((o) => html`
            <tr tabindex="0" data-id="${o.id}" role="button" aria-label="Open order ${orderNo(o.id)}">
              <td class="mono strong">${orderNo(o.id)}</td>
              <td>${fmtDate(o.created_at)}</td>
              ${mine ? '' : html`<td>${o.cashier}</td>`}
              <td class="num">${o.item_count}</td>
              <td><span class="pill pay-${o.payment_method}">${o.payment_method}</span></td>
              <td class="num mono">${money(o.total)}</td>
              <td><span class="pill st-${o.status}">${o.status}</span></td>
            </tr>`)}
        </tbody>
      </table>`);
  }

  async function openOrder(id) {
    let o;
    try { o = await api('/orders/' + id); } catch (e) { toast(e.message, 'error'); return; }
    const canRefund = can('orders.refund') && o.status === 'completed';
    const m = openModal(html`
      <div class="receipt-modal">
        <header class="modal-head no-print"><h2>Order ${orderNo(o.id)}</h2><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
        ${receipt(o)}
        <form class="refund-form no-print" hidden>
          <label>Reason for refund
            <input name="reason" maxlength="200" placeholder="e.g. Wrong item, customer complaint" required>
          </label>
          <p class="form-error" role="alert"></p>
          <div class="modal-actions">
            <button type="button" class="btn" data-cancel-refund>Cancel</button>
            <button class="btn danger" type="submit">Refund ${omr(o.total)}</button>
          </div>
        </form>
        <div class="modal-actions no-print" id="actions">
          <button class="btn" id="print">${icon('print', 18)} Print</button>
          ${canRefund ? html`<button class="btn danger-ghost" id="refund">Refund…</button>` : ''}
        </div>
      </div>`, { label: `Order ${orderNo(o.id)}` });

    const el = m.el;
    el.querySelector('#print').addEventListener('click', () => window.print());
    if (!canRefund) return;
    const form = el.querySelector('.refund-form'), actions = el.querySelector('#actions');
    el.querySelector('#refund').addEventListener('click', () => { form.hidden = false; actions.hidden = true; form.reason.focus(); });
    el.querySelector('[data-cancel-refund]').addEventListener('click', () => { form.hidden = true; actions.hidden = false; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        await api(`/orders/${o.id}/refund`, { method: 'POST', body: { reason: form.reason.value } });
        m.close();
        toast(`Order ${orderNo(o.id)} refunded. Stock restored.`, 'ok');
        load(true);
      } catch (err) {
        form.querySelector('.form-error').textContent = err.message;
        btn.disabled = false;
      }
    });
  }

  view.addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) openOrder(tr.dataset.id); });
  view.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-id]'); if (tr) openOrder(tr.dataset.id); } });
  view.querySelector('#status').addEventListener('change', (e) => { status = e.target.value; load(true); });
  view.querySelector('#q').addEventListener('input', debounce((e) => { q = e.target.value; load(true); }, 250));
  moreEl.addEventListener('click', () => load(false));

  await load(true);
}
