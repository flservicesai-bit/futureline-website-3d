import { api, html, mount, can, icon, toast, elapsedMin } from '../lib.js';

/*
 * Mirrors app/[locale]/(dashboard)/kitchen/page.tsx: four columns (New / Confirmed / In Progress / Ready),
 * urgency colouring at 10 and 20 minutes, per-item tick-off while cooking, one bump button per card.
 * The product pushes new orders over a socket; here a second browser tab updates through localStorage.
 */
const COLS = [
  { key: 'pending', label: 'New Orders', icon: 'bell', color: 'orange' },
  { key: 'confirmed', label: 'Confirmed', icon: 'bell', color: 'blue' },
  { key: 'preparing', label: 'In Progress', icon: 'kitchen', color: 'yellow' },
  { key: 'ready', label: 'Ready to Serve', icon: 'checkCircle', color: 'green' },
];
const NEXT = {
  pending: ['confirmed', 'Confirm'],
  confirmed: ['preparing', 'Start Preparing'],
  preparing: ['ready', 'Mark Ready'],
  ready: ['served', 'Mark Served'],
};

let redraw = null;
let seen = new Set();

export async function render(view) {
  const isKitchen = can('kitchen.access');
  let orders = [];
  let mobileCol = 'confirmed';
  let first = true;

  async function load() {
    orders = await api('/orders/active');
    draw();
  }

  function draw() {
    const fresh = first ? new Set() : new Set(orders.filter((o) => !seen.has(o.id)).map((o) => o.id));
    if (fresh.size) toast(`New order on the kitchen screen`, 'info');
    seen = new Set(orders.map((o) => o.id));
    first = false;
    mount(view, html`
      <div class="page-head">
        <h1>Kitchen Display</h1>
        <div class="kds-meta">
          <span>${orders.length} active orders</span>
          <button type="button" class="btn btn-outline sm" id="refresh">${icon('refresh', 14)} Refresh</button>
        </div>
      </div>
      <div class="kds-tabs" role="tablist" aria-label="Kitchen columns">
        ${COLS.map((c) => html`<button type="button" class="kds-tab ${c.color} ${mobileCol === c.key ? 'on' : ''}" data-col="${c.key}">${c.label} <b>${orders.filter((o) => o.status === c.key).length}</b></button>`)}
      </div>
      <div class="kds">
        ${COLS.map((c) => {
          const list = orders.filter((o) => o.status === c.key);
          return html`
          <section class="kds-col ${mobileCol === c.key ? 'mobile-on' : ''}" aria-label="${c.label}">
            <header class="kds-head ${c.color}">
              <span>${icon(c.icon, 18)} ${c.label}</span><span class="kds-count">${list.length}</span>
            </header>
            <div class="kds-list">
              ${list.length ? list.map((o) => {
                const m = elapsedMin(o.created_at);
                const urg = m >= 20 ? 'late' : m >= 10 ? 'warn' : '';
                const next = NEXT[o.status];
                return html`
                <article class="kds-card ${urg} ${fresh.has(o.id) ? 'flash' : ''}">
                  <div class="kc-head">
                    <div>
                      <b class="kc-no">${o.number}</b>
                      ${o.table ? html`<span class="tag blue">${o.table.number}</span>` : ''}
                      ${o.type === 'takeaway' ? html`<span class="tag purple">Takeaway</span>` : ''}
                      ${o.source === 'qr' ? html`<span class="tag fuchsia">QR</span>` : ''}
                    </div>
                    <span class="kc-time ${urg}">${icon('clock', 12)} ${m}m</span>
                  </div>
                  ${o.waiter ? html`<p class="kc-waiter">${o.waiter.name}</p>` : ''}
                  <div class="kc-items">
                    ${o.items.map((l) => html`
                      <div class="kc-item ${l.status}">
                        <div>
                          <span class="kc-q">${l.qty}x</span> ${l.name}
                          ${l.modifiers.length ? html`<p class="kc-mod">${l.modifiers.map((x) => x.name).join(', ')}</p>` : ''}
                          ${l.notes ? html`<p class="kc-note">${icon('alert', 10)} ${l.notes}</p>` : ''}
                        </div>
                        ${isKitchen && o.status === 'preparing' && l.status !== 'ready'
                          ? html`<button type="button" class="tick" data-tick="${o.id}:${l.id}" aria-label="Mark ${l.name} ready">✓</button>` : ''}
                      </div>`)}
                  </div>
                  ${isKitchen && next ? html`<button type="button" class="bump bump-${o.status}" data-bump="${o.id}" data-to="${next[0]}">${next[1]}</button>` : ''}
                </article>`;
              }) : html`<p class="kds-empty">No orders</p>`}
            </div>
          </section>`;
        })}
      </div>`);
  }

  view.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'refresh') { await load(); return; }
    if (b.dataset.col) { mobileCol = b.dataset.col; draw(); return; }
    try {
      if (b.dataset.bump) {
        b.disabled = true;
        const o = await api(`/orders/${b.dataset.bump}/status`, { method: 'PATCH', body: { status: b.dataset.to } });
        if (b.dataset.to === 'served') toast(o.status === 'completed' ? `${o.number} served and closed (already paid)` : `${o.number} served — awaiting payment`, 'success');
        await load();
      } else if (b.dataset.tick) {
        const [oid, lid] = b.dataset.tick.split(':');
        await api(`/orders/${oid}/items/${lid}/status`, { method: 'PATCH', body: { status: 'ready' } });
        await load();
      }
    } catch (err) { toast(err.message, 'error'); load(); }
  });

  await load();
  redraw = load;
  const timer = setInterval(() => { if (!document.querySelector('.backdrop')) load(); }, 30000);
  return () => { clearInterval(timer); redraw = null; };
}

export function live() { redraw?.(); }
