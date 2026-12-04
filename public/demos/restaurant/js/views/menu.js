import { api, html, raw, mount, can, omr, money, parseMoney, icon, openModal, toast } from '../lib.js';

/*
 * Mirrors app/[locale]/(dashboard)/menu/page.tsx: Categories / Items tabs, item cards with
 * availability toggle (hidden items disappear from the POS at once), add / edit / delete.
 */
let tab = 'items';
let selCat = null;
const EMOJI = ['🍽️', '🍗', '🥩', '🍔', '🌯', '🥗', '🍛', '🍚', '🐟', '🦐', '🍝', '🥘', '🍲', '🍰', '🍮', '🍨', '☕', '🥤', '🍋', '🧃'];

export async function render(view) {
  const edit = can('menu.edit');
  let menu = [];

  async function load() {
    menu = await api('/menu');
    if (!menu.some((c) => c.id === selCat)) selCat = menu[0]?.id ?? null;
    draw();
  }

  function draw() {
    mount(view, html`
      <div class="page-head"><h1>Menu Management</h1></div>
      <div class="seg-tabs">
        <button type="button" class="${tab === 'categories' ? 'on' : ''}" data-tab="categories">${icon('layers', 16)} Categories</button>
        <button type="button" class="${tab === 'items' ? 'on' : ''}" data-tab="items">${icon('menu', 16)} Items</button>
      </div>
      ${tab === 'categories' ? cats() : items()}`);
  }

  function cats() {
    return html`
      <div class="row-between mb">
        <span class="muted">${menu.length} categories</span>
        ${edit ? html`<button type="button" class="btn btn-primary" id="add-cat">${icon('plus', 16)} Add Category</button>` : ''}
      </div>
      <div class="cat-list">
        ${menu.map((c, i) => html`
          <div class="cat-row">
            <div class="cat-order">
              <button type="button" class="icon-btn sm" data-move="${c.id}" data-dir="-1" ${i === 0 ? raw('disabled') : ''} aria-label="Move ${c.name} up">${icon('arrowUp', 14)}</button>
              <button type="button" class="icon-btn sm" data-move="${c.id}" data-dir="1" ${i === menu.length - 1 ? raw('disabled') : ''} aria-label="Move ${c.name} down">${icon('arrowDown', 14)}</button>
            </div>
            <div class="grow"><b>${c.name}</b><p class="muted small">${c.items.length} items · ${c.items.filter((x) => !x.available).length} hidden</p></div>
            <button type="button" class="btn btn-outline sm" data-view-cat="${c.id}">View items</button>
            ${edit ? html`
              <button type="button" class="icon-btn" data-edit-cat="${c.id}" aria-label="Rename ${c.name}">${icon('pencil', 16)}</button>
              <button type="button" class="icon-btn danger" data-del-cat="${c.id}" aria-label="Delete ${c.name}">${icon('trash', 16)}</button>` : ''}
          </div>`)}
      </div>`;
  }

  function items() {
    const cat = menu.find((c) => c.id === selCat);
    const list = cat ? cat.items : [];
    return html`
      <div class="row-between mb wrap">
        <div class="row gap">
          <select id="cat-sel" class="input auto" aria-label="Category">
            ${menu.map((c) => html`<option value="${c.id}" ${c.id === selCat ? raw('selected') : ''}>${c.name}</option>`)}
          </select>
          <span class="muted small">${list.length} items</span>
        </div>
        ${edit ? html`<button type="button" class="btn btn-primary" id="add-item" ${menu.length ? '' : raw('disabled')}>${icon('plus', 16)} Add Item</button>` : ''}
      </div>
      ${!list.length ? html`<div class="empty-box">No results found</div>` : html`
      <div class="mi-grid">
        ${list.map((it) => html`
          <div class="mi-card ${it.available ? '' : 'off'}">
            <div class="mi-img">${it.emoji}</div>
            <div class="mi-body">
              <div class="mi-top">
                <h3>${it.name}</h3>
                <span class="tag ${it.available ? 'green' : 'red'}">${it.available ? 'Available' : 'Unavailable'}</span>
              </div>
              ${it.description ? html`<p class="mi-desc">${it.description}</p>` : ''}
              <div class="mi-meta">
                <span class="mi-price">${omr(it.price)}</span>
                ${it.prep_min ? html`<span class="muted small">${icon('clock', 12)} ${it.prep_min} min</span>` : ''}
                ${it.modifier_groups.length ? html`<span class="muted small">${it.modifier_groups.map((g) => g.name).join(' · ')}</span>` : ''}
              </div>
              ${edit ? html`
              <div class="mi-actions">
                <button type="button" class="mini-btn ${it.available ? 'orange' : 'green'}" data-avail="${it.id}">
                  ${icon(it.available ? 'eyeOff' : 'eye', 14)} ${it.available ? 'Mark unavailable' : 'Mark available'}
                </button>
                <span class="grow"></span>
                <button type="button" class="icon-btn" data-edit="${it.id}" aria-label="Edit ${it.name}">${icon('pencil', 16)}</button>
                <button type="button" class="icon-btn danger" data-del="${it.id}" aria-label="Delete ${it.name}">${icon('trash', 16)}</button>
              </div>` : ''}
            </div>
          </div>`)}
      </div>`}`;
  }

  function itemModal(it) {
    let emoji = it?.emoji || '🍽️';
    const m = openModal(html`
      <form id="f" novalidate>
        <div class="modal-head"><h3>${it ? 'Edit Item' : 'Add Item'}</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
        <label class="field-label" for="n">Name</label>
        <input id="n" class="input" required maxlength="40" value="${it?.name || ''}" autocomplete="off">
        <div class="row2">
          <div><label class="field-label" for="p">Price (OMR)</label><input id="p" class="input" inputmode="decimal" placeholder="0.000" value="${it ? money(it.price) : ''}"></div>
          <div><label class="field-label" for="t">Prep time (min)</label><input id="t" class="input" inputmode="numeric" value="${it?.prep_min ?? 10}"></div>
        </div>
        <label class="field-label" for="c">Category</label>
        <select id="c" class="input">${menu.map((c) => html`<option value="${c.id}" ${c.id === (it?.category_id ?? selCat) ? raw('selected') : ''}>${c.name}</option>`)}</select>
        <label class="field-label" for="ds">Description</label>
        <input id="ds" class="input" maxlength="140" value="${it?.description || ''}" autocomplete="off">
        <p class="field-label">Card picture</p>
        <div class="emoji-pick">${EMOJI.map((e) => html`<button type="button" class="em ${e === emoji ? 'on' : ''}" data-em="${e}" aria-label="Use ${e}">${e}</button>`)}</div>
        <p class="form-error" id="err" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`, { label: it ? 'Edit item' : 'Add item' });
    const f = m.el.querySelector('#f');
    f.addEventListener('click', (e) => {
      const b = e.target.closest('[data-em]'); if (!b) return;
      emoji = b.dataset.em;
      f.querySelectorAll('.em').forEach((x) => x.classList.toggle('on', x === b));
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { name: f.n.value, price: parseMoney(f.p.value), prep_min: f.t.value, category_id: +f.c.value, description: f.ds.value, emoji };
      try {
        if (it) await api(`/menu/items/${it.id}`, { method: 'PATCH', body });
        else await api('/menu/items', { method: 'POST', body });
        selCat = body.category_id;
        m.close(); toast(it ? 'Item updated' : 'Item added — it is on the POS now', 'success'); load();
      } catch (err) { f.querySelector('#err').textContent = err.message; }
    });
  }

  function catModal(c) {
    const m = openModal(html`
      <form id="f" novalidate>
        <div class="modal-head"><h3>${c ? 'Rename Category' : 'Add Category'}</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
        <label class="field-label" for="n">Name</label>
        <input id="n" class="input" maxlength="30" value="${c?.name || ''}" autocomplete="off">
        <p class="form-error" id="err" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button class="btn btn-primary" type="submit">Save</button></div>
      </form>`, { size: 'sm', label: 'Category' });
    const f = m.el.querySelector('#f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        if (c) await api(`/menu/categories/${c.id}`, { method: 'PATCH', body: { name: f.n.value } });
        else selCat = (await api('/menu/categories', { method: 'POST', body: { name: f.n.value } })).id;
        m.close(); toast('Category saved', 'success'); load();
      } catch (err) { f.querySelector('#err').textContent = err.message; }
    });
  }

  function confirmDelete(label, fn) {
    const m = openModal(html`
      <div class="modal-head"><h3>Delete ${label}?</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
      <p class="muted">This cannot be undone (Reset demo brings it back).</p>
      <div class="modal-actions"><button class="btn btn-outline" data-close>Cancel</button><button class="btn btn-danger" id="yes">Delete</button></div>`, { size: 'sm', label: 'Confirm delete' });
    m.el.querySelector('#yes').addEventListener('click', async () => {
      try { await fn(); m.close(); load(); } catch (err) { m.close(); toast(err.message, 'error'); }
    });
  }

  const findItem = (id) => menu.flatMap((c) => c.items).find((x) => x.id === +id);
  view.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    try {
      if (b.dataset.tab) { tab = b.dataset.tab; draw(); }
      else if (b.id === 'add-item') itemModal(null);
      else if (b.id === 'add-cat') catModal(null);
      else if (b.dataset.edit) itemModal(findItem(b.dataset.edit));
      else if (b.dataset.editCat) catModal(menu.find((c) => c.id === +b.dataset.editCat));
      else if (b.dataset.viewCat) { selCat = +b.dataset.viewCat; tab = 'items'; draw(); }
      else if (b.dataset.move) { await api(`/menu/categories/${b.dataset.move}`, { method: 'PATCH', body: { move: +b.dataset.dir } }); load(); }
      else if (b.dataset.avail) {
        const it = findItem(b.dataset.avail);
        await api(`/menu/items/${it.id}`, { method: 'PATCH', body: { available: !it.available } });
        toast(it.available ? `${it.name} hidden from the POS` : `${it.name} is back on the POS`, 'info'); load();
      } else if (b.dataset.del) { const it = findItem(b.dataset.del); confirmDelete(it.name, () => api(`/menu/items/${it.id}`, { method: 'DELETE' })); }
      else if (b.dataset.delCat) { const c = menu.find((x) => x.id === +b.dataset.delCat); confirmDelete(`category “${c.name}”`, () => api(`/menu/categories/${c.id}`, { method: 'DELETE' })); }
    } catch (err) { toast(err.message, 'error'); }
  });
  view.addEventListener('change', (e) => { if (e.target.id === 'cat-sel') { selCat = +e.target.value; draw(); } });

  await load();
  return null;
}
