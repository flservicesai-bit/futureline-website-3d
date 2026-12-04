import { api, html, mount, can, omr, icon, toast, elapsedMin, fmtElapsed, fmtDate, STATUS_LABEL, METHOD_LABEL, typeBadge, showReceipt } from '../lib.js';
import { openPayDialog } from '../pay.js';

/*
 * Mirrors app/[locale]/(dashboard)/orders/page.tsx: payment-status tabs, expandable order rows,
 * items table with VAT, payments, Close Bill for unpaid orders, receipt preview, Not Picked Up, Cancel with reason.
 */
const TABS = [
  ['all', 'All', ''], ['awaiting_payment', 'Unpaid', 'amber'], ['paid', 'Paid', 'green'],
  ['not_picked_up', 'Not Picked', 'orange'], ['cancelled', 'Cancelled', 'red'],
];
let filter = 'all';
let redraw = null;

export async function render(view) {
  let page = 1;
  let date = '';
  let data = null;
  let open = null;
  let cancelling = null;

  async function load() {
    const q = new URLSearchParams({ filter, page: String(page) });
    if (date) q.set('date', date);
    data = await api('/orders?' + q);
    if (page > data.pages) { page = data.pages; return load(); }
    draw();
  }

  function draw() {
    mount(view, html`
      <div class="page-head">
        <h1>Orders</h1>
        <div class="head-tools">
          <label class="date-pick hide-xs">${icon('calendar', 14, 'muted')}<input type="date" id="d" value="${date}" aria-label="Filter by date"></label>
          ${date ? html`<button type="button" class="icon-btn" id="clear-d" aria-label="Clear date">${icon('xCircle', 18)}</button>` : ''}
          <button type="button" class="icon-btn bordered live-dot" id="refresh" title="Refresh" aria-label="Refresh">${icon('refresh', 16)}</button>
        </div>
      </div>
      <div class="status-tabs" role="tablist">
        ${TABS.map(([k, l, c]) => html`<button type="button" role="tab" aria-selected="${filter === k}" class="st-tab ${c} ${filter === k ? 'on' : ''}" data-f="${k}">${c && filter !== k ? html`<i class="dot ${c}"></i>` : ''}${l}</button>`)}
      </div>
      ${!data.orders.length ? html`<div class="empty-box">No results found</div>` : html`
      <div class="order-list">
        ${data.orders.map((o) => {
          const m = elapsedMin(o.created_at);
          const done = ['completed', 'cancelled', 'not_picked_up'].includes(o.status);
          const unpaid = o.payment_status === 'pending' && !['cancelled', 'not_picked_up'].includes(o.status);
          const ec = done ? '' : m >= 30 ? 'late' : m >= 15 ? 'warn' : '';
          const isOpen = open === o.id;
          return html`
          <div class="orow ${isOpen ? 'open' : ''}">
            <button type="button" class="orow-btn" data-open="${o.id}" aria-expanded="${isOpen}">
              <div class="orow-no"><span class="k">Order #</span><b>${o.number}</b></div>
              <span class="hide-sm">${typeBadge(o)}</span>
              ${o.table ? html`<div class="orow-f"><span class="k">Table</span><span>${o.table.number}</span></div>` : html`<div class="orow-f hide-sm"><span class="k">Time</span><span>${fmtDate(o.created_at).split(', ')[1] || ''}</span></div>`}
              ${o.source === 'qr' ? html`<span class="tag fuchsia">QR</span>` : ''}
              ${unpaid ? html`<span class="tag amber strong">UNPAID</span>` : ''}
              ${o.waiter ? html`<div class="orow-f hide-md"><span class="k">Waiter</span><span>${o.waiter.name}</span></div>` : ''}
              <span class="status s-${o.status}">${STATUS_LABEL[o.status]}</span>
              <div class="orow-total"><span class="k">Total</span><b>${omr(o.total)}</b></div>
              <span class="orow-time ${ec}">${icon('clock', 14)} ${done ? fmtDate(o.created_at) : fmtElapsed(m)}</span>
              ${icon(isOpen ? 'chevUp' : 'chevDown', 18, 'muted')}
            </button>
            ${isOpen ? detail(o, unpaid, done) : ''}
          </div>`;
        })}
      </div>
      ${data.pages > 1 ? html`
        <div class="pager">
          <span>${data.total} orders</span>
          <div>
            <button type="button" class="icon-btn bordered" id="prev" ${page <= 1 ? 'disabled' : ''} aria-label="Previous page">${icon('chevLeft', 16)}</button>
            <span>Page ${page} of ${data.pages}</span>
            <button type="button" class="icon-btn bordered" id="next" ${page >= data.pages ? 'disabled' : ''} aria-label="Next page">${icon('chevRight', 16)}</button>
          </div>
        </div>` : ''}`}`);
    const pv = view.querySelector('#prev'), nx = view.querySelector('#next');
    if (pv) pv.disabled = page <= 1;
    if (nx) nx.disabled = page >= data.pages;
    view.querySelector('#cancel-reason')?.focus();
  }

  function detail(o, unpaid, done) {
    const canAct = can('pos.access') || can('orders.cancel');
    return html`
    <div class="odetail">
      <div class="od-items">
        <h3>${icon('hash', 14)} Items (${o.items.length})</h3>
        <table class="tbl">
          <thead><tr><th>Item</th><th class="c">Qty</th><th class="r hide-xs">Price</th><th class="r">Total</th></tr></thead>
          <tbody>${o.items.map((l) => html`
            <tr><td><b>${l.name}</b>
              ${l.modifiers.length ? html`<p class="muted small">${l.modifiers.map((x) => x.name).join(', ')}</p>` : ''}
              ${l.notes ? html`<p class="note-txt">${l.notes}</p>` : ''}</td>
              <td class="c">${l.qty}</td><td class="r hide-xs">${omr(l.unit_price + l.modifiers_total)}</td><td class="r"><b>${omr(l.subtotal)}</b></td></tr>`)}</tbody>
        </table>
        <div class="od-totals">
          <div class="kv"><span>Subtotal</span><span>${omr(o.subtotal)}</span></div>
          <div class="kv"><span>VAT (5%)</span><span>${omr(o.vat)}</span></div>
          <div class="kv total"><span>Total</span><span>${omr(o.total)}</span></div>
        </div>
      </div>
      <div class="od-side">
        ${o.cancel_reason ? html`<div class="box red"><p class="box-k">Cancelled</p><p>${o.cancel_reason}</p></div>` : ''}
        ${o.payments.length ? html`
          <div class="box"><p class="box-k">${icon('card', 14)} Payments</p>
            ${o.payments.map((p) => html`<div class="kv"><span>${icon(p.method, 14, 'pm-' + p.method)} ${METHOD_LABEL[p.method]}${p.change ? html` <span class="muted small">(change ${omr(p.change)})</span>` : ''}</span><b>${omr(p.amount)}</b></div>`)}
          </div>` : ''}
        ${unpaid && can('pos.access') ? html`
          <button type="button" class="btn btn-close-bill" data-bill="${o.id}">${icon('cash', 16)} Close Bill · ${omr(o.total)}</button>` : ''}
        <button type="button" class="btn btn-outline" data-receipt="${o.id}">${icon('printer', 14)} Preview receipt</button>
        ${!done && canAct ? html`
          ${can('pos.access') ? html`<button type="button" class="btn btn-rose" data-npu="${o.id}">Not Picked Up</button>` : ''}
          ${can('orders.cancel') ? (!['pending', 'confirmed', 'preparing'].includes(o.status) ? '' : cancelling === o.id ? html`
            <div class="cancel-box">
              <textarea id="cancel-reason" class="input" rows="2" placeholder="Cancellation reason..." maxlength="120"></textarea>
              <div class="row2"><button type="button" class="btn btn-danger" id="do-cancel" data-id="${o.id}">Confirm</button><button type="button" class="btn btn-outline" id="no-cancel">Cancel</button></div>
            </div>` : html`<button type="button" class="btn btn-outline-red" data-cancel="${o.id}">${icon('xCircle', 14)} Cancel</button>`)
          : html`<p class="muted small">Only the owner can cancel orders.</p>`}` : ''}
      </div>
    </div>`;
  }

  view.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const find = (id) => data.orders.find((o) => o.id === +id);
    try {
      if (b.dataset.f) { filter = b.dataset.f; page = 1; open = null; await load(); }
      else if (b.dataset.open) { open = open === +b.dataset.open ? null : +b.dataset.open; cancelling = null; draw(); }
      else if (b.id === 'refresh') { await load(); toast('Orders refreshed', 'info'); }
      else if (b.id === 'clear-d') { date = ''; page = 1; await load(); }
      else if (b.id === 'prev') { page--; await load(); }
      else if (b.id === 'next') { page++; await load(); }
      else if (b.dataset.receipt) showReceipt(find(b.dataset.receipt));
      else if (b.dataset.bill) {
        const o = find(b.dataset.bill);
        openPayDialog(o.total, `Close Bill — ${o.number}`, async (pay) => {
          try {
            const r = await api(`/orders/${o.id}/payment`, { method: 'POST', body: pay });
            toast(r.status === 'completed' ? `${r.number} paid and completed${r.table ? ` — table ${r.table.number} is free` : ''}` : `${r.number} paid`, 'success');
            await load();
            return true;
          } catch (err) { toast(err.message, 'error'); return false; }
        });
      } else if (b.dataset.npu) {
        const r = await api(`/orders/${b.dataset.npu}/status`, { method: 'PATCH', body: { status: 'not_picked_up' } });
        toast(`${r.number} marked not picked up`, 'info'); await load();
      } else if (b.dataset.cancel) { cancelling = +b.dataset.cancel; draw(); }
      else if (b.id === 'no-cancel') { cancelling = null; draw(); }
      else if (b.id === 'do-cancel') {
        const reason = view.querySelector('#cancel-reason').value;
        const r = await api(`/orders/${b.dataset.id}/status`, { method: 'PATCH', body: { status: 'cancelled', reason } });
        cancelling = null; toast(`${r.number} cancelled`, 'info'); await load();
      }
    } catch (err) { toast(err.message, 'error'); }
  });
  view.addEventListener('change', (e) => { if (e.target.id === 'd') { date = e.target.value; page = 1; open = null; load(); } });

  await load();
  redraw = () => { if (cancelling == null) load(); };
  // The product auto-refreshes the list every 10 seconds.
  const timer = setInterval(() => { if (!document.querySelector('.backdrop') && cancelling == null) load(); }, 10000);
  return () => { clearInterval(timer); redraw = null; };
}

export function live() { redraw?.(); }
