import { api, html, raw, mount, can, omr, icon, openModal, toast, STATUS_LABEL } from '../lib.js';

/*
 * Mirrors app/[locale]/(dashboard)/tables/page.tsx: floor tabs with counts, colour-coded table cards
 * (available / occupied / reserved / needs cleaning), a per-table action menu, add / edit / delete.
 * Tables turn occupied when a dine-in order is placed and free up when the bill is closed.
 */
const ST = { available: 'Available', occupied: 'Occupied', reserved: 'Reserved', needs_cleaning: 'Needs Cleaning' };
let floor = null;
let redraw = null;

export async function render(view) {
  const edit = can('tables.edit');
  let tables = [];
  let menuFor = null;

  async function load() {
    tables = await api('/tables');
    const floors = [...new Set(tables.map((t) => t.floor))];
    if (!floors.includes(floor)) floor = floors[0] || null;
    draw();
  }

  function draw() {
    const floors = [...new Set(tables.map((t) => t.floor))];
    const list = tables.filter((t) => t.floor === floor);
    const count = (s) => tables.filter((t) => t.status === s).length;
    mount(view, html`
      <div class="page-head">
        <h1>Table Management</h1>
        ${edit ? html`<button type="button" class="btn btn-primary" id="add">${icon('plus', 16)} Add Table</button>` : ''}
      </div>
      <div class="legend">
        ${Object.entries(ST).map(([k, l]) => html`<span><i class="dot st-${k}"></i>${l} <b>${count(k)}</b></span>`)}
      </div>
      <div class="seg-tabs">
        ${floors.map((f) => html`<button type="button" class="${f === floor ? 'on' : ''}" data-floor="${f}">${f[0].toUpperCase() + f.slice(1)} <span class="muted small">(${tables.filter((t) => t.floor === f).length})</span></button>`)}
      </div>
      ${!list.length ? html`<div class="empty-box">${icon('chair', 40)}<p>No tables on this floor</p></div>` : html`
      <div class="tbl-grid">
        ${list.map((t) => html`
          <div class="tcard-wrap">
            <button type="button" class="tcard st-${t.status}" data-t="${t.id}" aria-expanded="${menuFor === t.id}">
              <div class="tc-top">${icon('chair', 20)}<span class="tag st-${t.status}">${ST[t.status]}</span></div>
              <p class="tc-num">${t.number}</p>
              <p class="tc-cap">${icon('user', 13)} ${t.capacity} seats</p>
              ${t.order ? html`<p class="tc-order">${t.order.number} · ${STATUS_LABEL[t.order.status]}<br><b>${omr(t.order.total)}</b>${t.order.paid ? ' · paid' : ''}</p>` : ''}
            </button>
            ${menuFor === t.id ? html`
              <div class="tmenu" role="menu">
                ${t.order ? html`<a class="tm-item" href="#/orders">${icon('orders', 15)} Open orders</a>` : html`<a class="tm-item" href="#/pos" data-seat="${t.id}">${icon('pos', 15)} New order here</a>`}
                <p class="tm-k">Status</p>
                ${Object.entries(ST).map(([k, l]) => html`<button type="button" class="tm-item sub ${t.status === k ? 'cur' : ''}" data-set="${t.id}" data-st="${k}" ${t.order && k !== 'occupied' ? raw('disabled') : ''}><i class="dot st-${k}"></i>${l}</button>`)}
                ${edit ? html`
                  <button type="button" class="tm-item" data-edit="${t.id}">${icon('pencil', 15)} Edit</button>
                  <button type="button" class="tm-item red" data-del="${t.id}" ${t.order ? raw('disabled') : ''}>${icon('trash', 15)} Delete</button>` : ''}
              </div>` : ''}
          </div>`)}
      </div>`}`);
  }

  function tableModal(t) {
    const m = openModal(html`
      <form id="f" novalidate>
        <div class="modal-head"><h3>${t ? 'Edit' : 'Add Table'}</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
        <label class="field-label" for="n">Table Number</label><input id="n" class="input" maxlength="6" value="${t?.number || ''}" placeholder="e.g. T9" autocomplete="off">
        <label class="field-label" for="c">Capacity</label><input id="c" class="input" inputmode="numeric" value="${t?.capacity || 4}">
        <label class="field-label" for="fl">Floor</label><input id="fl" class="input" value="${t?.floor || floor || 'ground'}" list="floors" autocomplete="off">
        <datalist id="floors">${[...new Set(tables.map((x) => x.floor))].map((f) => html`<option value="${f}">`)}</datalist>
        <p class="form-error" id="err" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`, { size: 'sm', label: 'Table' });
    const f = m.el.querySelector('#f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { number: f.n.value, capacity: f.c.value, floor: f.fl.value };
      try {
        if (t) await api(`/tables/${t.id}`, { method: 'PATCH', body }); else await api('/tables', { method: 'POST', body });
        floor = body.floor.trim().toLowerCase(); menuFor = null; m.close(); toast('Table saved', 'success'); load();
      } catch (err) { f.querySelector('#err').textContent = err.message; }
    });
  }

  view.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-seat]');
    if (a) { sessionStorage.setItem('rpos-seat', a.dataset.seat); return; }
    const b = e.target.closest('button');
    if (!b) { if (menuFor && !e.target.closest('.tmenu')) { menuFor = null; draw(); } return; }
    try {
      if (b.dataset.floor) { floor = b.dataset.floor; menuFor = null; draw(); }
      else if (b.dataset.t) { menuFor = menuFor === +b.dataset.t ? null : +b.dataset.t; draw(); }
      else if (b.id === 'add') tableModal(null);
      else if (b.dataset.edit) tableModal(tables.find((t) => t.id === +b.dataset.edit));
      else if (b.dataset.set) { await api(`/tables/${b.dataset.set}`, { method: 'PATCH', body: { status: b.dataset.st } }); menuFor = null; load(); }
      else if (b.dataset.del) { await api(`/tables/${b.dataset.del}`, { method: 'DELETE' }); menuFor = null; toast('Table deleted', 'info'); load(); }
    } catch (err) { toast(err.message, 'error'); }
  });

  await load();
  redraw = () => { if (menuFor == null) load(); };
  return () => { redraw = null; };
}

export function live() { redraw?.(); }
