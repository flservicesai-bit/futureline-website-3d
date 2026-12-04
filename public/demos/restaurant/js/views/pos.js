import { api, html, raw, mount, can, money, omr, icon, openModal, toast } from '../lib.js';
import { openPayDialog } from '../pay.js';

/*
 * Mirrors app/[locale]/(dashboard)/pos/page.tsx with components/pos/*:
 * Dine-In / Takeaway toggle, table selector, category pills + sort, item cards, modifier dialog,
 * cart with notes, "Order & Pay Later" (goes straight to the kitchen) and "Order & Pay Now" (payment dialog).
 */

// Cart lives at module level so switching pages keeps the order open (the product persists it too).
const cart = { lines: [], type: 'dine_in', table: null };
let sortBy = localStorage.getItem('rpos-menu-sort') || 'featured';
const VAT_BP = 500;

const SORTS = { featured: 'Featured', price_asc: 'Price: low to high', price_desc: 'Price: high to low', name_az: 'Name: A to Z' };

export async function render(view) {
  let menu = await api('/menu');
  let catId = 'all';
  let lastOrder = null;
  let busy = false;
  const items = () => menu.flatMap((c) => c.items);

  // Drop lines whose item was removed or switched off in Menu since they were added.
  cart.lines = cart.lines.filter((l) => items().some((i) => i.id === l.item_id && i.available));

  // "New order here" from the Tables page seats the order at that table.
  const seat = sessionStorage.getItem('rpos-seat');
  if (seat) {
    sessionStorage.removeItem('rpos-seat');
    const t = (await api('/tables')).find((x) => x.id === +seat && !x.order);
    if (t) { cart.type = 'dine_in'; cart.table = { id: t.id, number: t.number }; }
  }

  mount(view, html`
    <div class="pos">
      <div class="pos-left">
        <div class="pos-toolbar">
          <div class="seg-toggle" role="group" aria-label="Order type">
            <button type="button" data-type="dine_in">${icon('dine', 16)} Dine-In</button>
            <button type="button" data-type="takeaway">${icon('bag', 16)} Takeaway</button>
          </div>
          <button type="button" class="table-btn" id="table-btn"></button>
          <span class="printer-chip" title="In the product a local print bridge prints the receipt and kitchen ticket">${icon('printer', 13)} Printer: demo</span>
        </div>
        <div class="menu-card">
          <div class="cat-pills" id="cats" role="tablist" aria-label="Categories"></div>
          <div class="sort-row"><label>Sort <select id="sort" class="mini-select">${Object.entries(SORTS).map(([k, v]) => html`<option value="${k}" ${k === sortBy ? raw('selected') : ''}>${v}</option>`)}</select></label></div>
          <div class="item-grid" id="grid"></div>
        </div>
      </div>
      <aside class="cart-panel" id="cart" aria-label="Cart"></aside>
      <div class="sheet-scrim" id="sheet-scrim"></div>
      <button type="button" class="mobile-cart-bar" id="mbar"></button>
    </div>`);

  const $ = (s) => view.querySelector(s);
  const cartEl = $('#cart');

  const totals = () => {
    const subtotal = cart.lines.reduce((s, l) => s + (l.price + l.mods_total) * l.qty, 0);
    const vat = Math.round((subtotal * VAT_BP) / 10000);
    return { subtotal, vat, total: subtotal + vat, count: cart.lines.reduce((s, l) => s + l.qty, 0) };
  };

  function drawToolbar() {
    view.querySelectorAll('[data-type]').forEach((b) => b.classList.toggle('on', b.dataset.type === cart.type));
    const tb = $('#table-btn');
    tb.hidden = cart.type !== 'dine_in';
    tb.className = 'table-btn ' + (cart.table ? 'chosen' : 'missing');
    mount(tb, html`${icon('chair', 15)} ${cart.table ? `Table ${cart.table.number}` : 'Select Table'}`);
  }

  function drawCats() {
    mount($('#cats'), html`
      <button class="pill-tab ${catId === 'all' ? 'on' : ''}" data-cat="all" role="tab" aria-selected="${catId === 'all'}">All</button>
      ${menu.map((c) => html`<button class="pill-tab ${catId === c.id ? 'on' : ''}" data-cat="${c.id}" role="tab" aria-selected="${catId === c.id}">${c.name}</button>`)}`);
  }

  function visible() {
    let list = (catId === 'all' ? items() : menu.find((c) => c.id === catId)?.items || []).filter((i) => i.available);
    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
    if (sortBy === 'name_az') list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }

  function drawGrid() {
    const list = visible();
    if (!list.length) { mount($('#grid'), html`<div class="empty-box small">No results found</div>`); return; }
    mount($('#grid'), html`${list.map((it, i) => {
      const inCart = cart.lines.filter((l) => l.item_id === it.id).reduce((s, l) => s + l.qty, 0);
      return html`
      <button class="item-card" type="button" data-item="${it.id}" style="--i:${Math.min(i, 20)}" aria-label="${it.name}, OMR ${money(it.price)}">
        <span class="ic-img" aria-hidden="true">${it.emoji}</span>
        <span class="ic-body">
          <span class="ic-name">${it.name}</span>
          ${it.prep_min ? html`<span class="ic-prep">~${it.prep_min} min</span>` : ''}
          <span class="ic-price">${omr(it.price)}</span>
        </span>
        ${inCart ? html`<span class="ic-qty">${inCart}</span>` : ''}
        ${it.modifier_groups.length ? html`<span class="ic-opt" title="Has options">+ options</span>` : ''}
      </button>`;
    })}`);
  }

  function drawCart() {
    const t = totals();
    const head = cart.type === 'dine_in'
      ? (cart.table ? `Dine-In · Table ${cart.table.number}` : 'Dine-In · no table yet')
      : 'Takeaway';
    mount(cartEl, html`
      <div class="cart-head">
        <div><h2>Cart</h2><p class="muted small">${head}</p></div>
        <button type="button" class="icon-btn sheet-close" id="sheet-close" aria-label="Close cart">${icon('x', 18)}</button>
      </div>
      ${lastOrder && !cart.lines.length ? html`
        <div class="placed">
          <span class="placed-ico">${icon('checkCircle', 22)}</span>
          <div>
            <p><b>${lastOrder.number}</b> sent to the kitchen</p>
            <p class="small">${lastOrder.paid ? 'Paid' : 'Pay later — close the bill from Orders'} · ${omr(lastOrder.total)}</p>
            <p class="placed-links">
              ${can('kitchen.access') ? html`<a href="#/kitchen">Watch it in Kitchen Display →</a>` : ''}
              <a href="#/orders">Open Orders →</a>
            </p>
          </div>
        </div>` : ''}
      <div class="cart-lines">
        ${cart.lines.length ? cart.lines.map((l) => html`
          <div class="cline">
            <div class="cline-top">
              <div class="cline-main">
                <p class="cline-name">${l.name}</p>
                ${l.mods.length ? html`<p class="cline-mods">${l.mods.map((m) => m.name).join(', ')}</p>` : ''}
                <p class="cline-unit">${omr(l.price)}${l.mods_total ? ` + ${omr(l.mods_total)}` : ''}</p>
              </div>
              <p class="cline-sub">${omr((l.price + l.mods_total) * l.qty)}</p>
            </div>
            ${l.editing
              ? html`<input class="input note-in" data-note-in="${l.key}" value="${l.notes}" placeholder="Add note… (Enter to save)" maxlength="80">`
              : l.notes ? html`<p class="cline-note">“${l.notes}”</p>` : ''}
            <div class="cline-ctl">
              <div class="qty">
                <button type="button" data-dec="${l.key}" aria-label="Decrease ${l.name}">${icon('minus', 14)}</button>
                <span>${l.qty}</span>
                <button type="button" data-inc="${l.key}" aria-label="Increase ${l.name}">${icon('plus', 14)}</button>
              </div>
              <div>
                <button type="button" class="icon-btn sm" data-note="${l.key}" aria-label="Kitchen note for ${l.name}" title="Kitchen note">${icon('note', 14)}</button>
                <button type="button" class="icon-btn sm danger" data-del="${l.key}" aria-label="Remove ${l.name}" title="Remove">${icon('trash', 14)}</button>
              </div>
            </div>
          </div>`) : html`
          <div class="cart-empty">${icon('pos', 44)}<p>Cart is empty</p><p class="small">Tap a dish to add it</p></div>`}
      </div>
      ${cart.lines.length ? html`
        <div class="cart-foot">
          <div class="kv"><span>Subtotal</span><span>${omr(t.subtotal)}</span></div>
          <div class="kv"><span>VAT (5%)</span><span>${omr(t.vat)}</span></div>
          <div class="kv total"><span>Total</span><span>${omr(t.total)}</span></div>
          <div class="cart-actions">
            <button type="button" class="btn btn-later" id="pay-later">${icon('clock', 18)} Order &amp; Pay Later</button>
            <button type="button" class="btn btn-primary btn-big" id="pay-now">${icon('card', 18)} Order &amp; Pay Now</button>
          </div>
          <button type="button" class="link-btn" id="clear">Clear cart</button>
        </div>` : ''}`);
    const mbar = $('#mbar');
    mbar.hidden = !cart.lines.length;
    mount(mbar, html`<span class="mb-count">${t.count}</span><span>View cart</span><b>${omr(t.total)}</b>`);
    cartEl.querySelector('[data-note-in]')?.focus();
  }

  const drawAll = () => { drawToolbar(); drawCats(); drawGrid(); drawCart(); };

  /* ---- adding items ---- */
  function addLine(it, optionIds = []) {
    const mods = it.modifier_groups.flatMap((g) => g.options.filter((o) => optionIds.includes(o.id)));
    const key = `${it.id}:${optionIds.slice().sort((a, b) => a - b).join('-')}`;
    const ex = cart.lines.find((l) => l.key === key);
    if (ex) ex.qty += 1;
    else cart.lines.push({ key, item_id: it.id, name: it.name, price: it.price, qty: 1, options: optionIds, mods: mods.map((m) => ({ name: m.name, price: m.price })), mods_total: mods.reduce((s, m) => s + m.price, 0), notes: '' });
    lastOrder = null;
    drawGrid(); drawCart();
  }

  function modifierDialog(it) {
    const sel = {};
    const m = openModal(html`
      <div class="modal-head"><div><h3>${it.name}</h3><p class="muted">${omr(it.price)}</p></div><button class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
      ${it.modifier_groups.map((g) => html`
        <div class="mod-group">
          <p class="mod-title">${g.name}${g.required ? html`<span class="req">*</span>` : ''}<span class="muted small">${g.max > 1 ? ` up to ${g.max}` : ''}</span></p>
          ${g.options.map((o) => html`
            <button type="button" class="mod-opt" data-g="${g.id}" data-o="${o.id}" aria-pressed="false">
              <span>${o.name}</span>${o.price ? html`<span class="muted small">+${omr(o.price)}</span>` : ''}
            </button>`)}
        </div>`)}
      <div class="modal-actions"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" id="add" disabled>Add to Cart</button></div>`,
    { size: 'sm', label: `Options for ${it.name}` });
    const addBtn = m.el.querySelector('#add');
    const sync = () => {
      m.el.querySelectorAll('.mod-opt').forEach((b) => {
        const on = (sel[b.dataset.g] || []).includes(+b.dataset.o);
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      });
      addBtn.disabled = it.modifier_groups.some((g) => g.required && !(sel[g.id] || []).length);
    };
    m.el.addEventListener('click', (e) => {
      const b = e.target.closest('.mod-opt'); if (!b) return;
      const g = it.modifier_groups.find((x) => x.id === b.dataset.g);
      const o = +b.dataset.o;
      const cur = sel[g.id] || [];
      if (cur.includes(o)) sel[g.id] = cur.filter((x) => x !== o);
      else if (g.max === 1) sel[g.id] = [o];
      else if (cur.length < g.max) sel[g.id] = [...cur, o];
      sync();
    });
    addBtn.addEventListener('click', () => { addLine(it, Object.values(sel).flat()); m.close(); });
    sync();
  }

  /* ---- table selector (components/pos/table-selector.tsx) ---- */
  async function tableSelector() {
    const tables = await api('/tables');
    const floors = [...new Set(tables.map((t) => t.floor))];
    let floor = cart.table ? tables.find((t) => t.id === cart.table.id)?.floor || floors[0] : floors[0];
    const m = openModal(html`<div id="ts"></div>`, { size: 'lg', label: 'Select table' });
    const box = m.el.querySelector('#ts');
    const draw = () => mount(box, html`
      <div class="modal-head"><h3>Select Table</h3><button class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
      <div class="floor-tabs">${floors.map((f) => html`<button type="button" class="floor-tab ${f === floor ? 'on' : ''}" data-floor="${f}">${f[0].toUpperCase() + f.slice(1)}</button>`)}</div>
      <div class="ts-grid">
        ${tables.filter((t) => t.floor === floor).map((t) => {
          const busyT = !!t.order;
          return html`<button type="button" class="ts-table st-${t.status} ${cart.table?.id === t.id ? 'sel' : ''}" data-table="${t.id}" ${busyT ? raw('disabled') : ''}>
            <span class="ts-num">${t.number}</span>
            <span class="ts-cap">${t.capacity} seats</span>
            <span class="ts-st">${busyT ? `Occupied · ${t.order.number}` : t.status.replace('_', ' ')}</span>
          </button>`;
        })}
      </div>
      <div class="modal-actions"><button class="btn btn-outline" data-close>Close</button></div>`);
    box.addEventListener('click', (e) => {
      const f = e.target.closest('[data-floor]');
      if (f) { floor = f.dataset.floor; draw(); return; }
      const tb = e.target.closest('[data-table]');
      if (tb && !tb.disabled) {
        const t = tables.find((x) => x.id === +tb.dataset.table);
        cart.table = { id: t.id, number: t.number };
        m.close(); drawToolbar(); drawCart();
      }
    });
    draw();
  }

  /* ---- placing the order ---- */
  const payload = (payment) => ({
    type: cart.type, table_id: cart.type === 'dine_in' ? cart.table?.id : null,
    items: cart.lines.map((l) => ({ item_id: l.item_id, qty: l.qty, options: l.options, notes: l.notes })), payment,
  });
  function ready() {
    if (cart.type === 'dine_in' && !cart.table) { toast('Select a table for this dine-in order', 'error'); tableSelector(); return false; }
    return true;
  }
  async function place(payment) {
    if (busy) return null;
    busy = true;
    try {
      const o = await api('/orders', { method: 'POST', body: payload(payment) });
      lastOrder = { number: o.number, total: o.total, paid: o.payment_status === 'completed' };
      cart.lines = []; cart.table = null;
      cartEl.classList.remove('open'); view.querySelector('.pos').classList.remove('sheet-open');
      toast(`Order placed — ${o.number}${payment ? '' : ' — Pay Later'}`, 'success');
      drawAll();
      return o;
    } catch (e) { toast(e.message, 'error'); return null; } finally { busy = false; }
  }

  const payDialog = () => openPayDialog(totals().total, 'Pay Now', async (pay) => !!(await place(pay)));

  /* ---- events ---- */
  view.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.type) { cart.type = t.dataset.type; if (cart.type === 'takeaway') cart.table = null; drawToolbar(); drawCart(); return; }
    if (t.id === 'table-btn') { tableSelector(); return; }
    if (t.dataset.cat) { catId = t.dataset.cat === 'all' ? 'all' : +t.dataset.cat; drawCats(); drawGrid(); return; }
    if (t.dataset.item) {
      const it = items().find((x) => x.id === +t.dataset.item);
      if (it.modifier_groups.length) modifierDialog(it); else addLine(it);
      return;
    }
    const line = (k) => cart.lines.find((l) => l.key === k);
    if (t.dataset.inc) { line(t.dataset.inc).qty++; drawGrid(); drawCart(); return; }
    if (t.dataset.dec) { const l = line(t.dataset.dec); l.qty--; if (l.qty < 1) cart.lines = cart.lines.filter((x) => x !== l); drawGrid(); drawCart(); return; }
    if (t.dataset.del) { cart.lines = cart.lines.filter((x) => x.key !== t.dataset.del); drawGrid(); drawCart(); return; }
    if (t.dataset.note) { const l = line(t.dataset.note); cart.lines.forEach((x) => { x.editing = false; }); l.editing = true; drawCart(); return; }
    if (t.id === 'clear') { cart.lines = []; drawGrid(); drawCart(); return; }
    if (t.id === 'pay-later') { if (ready()) place(null); return; }
    if (t.id === 'pay-now') { if (ready()) payDialog(); return; }
    if (t.id === 'mbar') { cartEl.classList.add('open'); view.querySelector('.pos').classList.add('sheet-open'); return; }
    if (t.id === 'sheet-close') { cartEl.classList.remove('open'); view.querySelector('.pos').classList.remove('sheet-open'); }
  });
  $('#sheet-scrim').addEventListener('click', () => { cartEl.classList.remove('open'); view.querySelector('.pos').classList.remove('sheet-open'); });
  const saveNote = (inp) => {
    const l = cart.lines.find((x) => x.key === inp.dataset.noteIn);
    if (l && l.editing) { l.notes = inp.value.trim(); l.editing = false; drawCart(); }
  };
  cartEl.addEventListener('keydown', (e) => { if (e.target.dataset.noteIn && e.key === 'Enter') saveNote(e.target); });
  cartEl.addEventListener('focusout', (e) => { if (e.target.dataset?.noteIn) setTimeout(() => saveNote(e.target), 0); });
  $('#sort').addEventListener('change', (e) => { sortBy = e.target.value; localStorage.setItem('rpos-menu-sort', sortBy); drawGrid(); });

  drawAll();
  return null;
}
