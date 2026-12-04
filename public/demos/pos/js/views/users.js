import { api, html, raw, mount, state, icon, openModal, toast, fmtDate, fmtDateFull } from '../lib.js';

const ROLE_HELP = {
  owner: 'Full access including refunds, stock, team and profit reports',
  cashier: 'Sell and view own orders. Discounts capped at 10%',
  viewer: 'Read-only: reports (no profit), orders and stock',
};

export async function render(view) {
  let users = [];

  mount(view, html`
    <section class="page">
      <header class="page-head">
        <div><h1>Team</h1><p class="sub">Who can use this till, and what they can do</p></div>
        <button class="btn primary" id="new">${icon('plus', 18)} Add person</button>
      </header>
      <div class="grid-2 users-grid">
        <div class="card table-wrap span-2" id="list"></div>
        <div class="card pad span-2">
          <div class="card-head"><h3>Roles</h3></div>
          <div class="role-help">${Object.entries(ROLE_HELP).map(([r, h]) => html`<div><span class="role role-${r}">${r}</span><p>${h}</p></div>`)}</div>
        </div>
        <div class="card pad span-2"><div class="card-head"><h3>Activity log</h3><span class="muted">latest 40 events</span></div><div id="audit"></div></div>
      </div>
    </section>`);
  const listEl = view.querySelector('#list'), auditEl = view.querySelector('#audit');

  async function load() {
    const [u, a] = await Promise.all([api('/users'), api('/audit')]);
    users = u;
    mount(listEl, html`
      <table class="tbl">
        <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Added</th><th class="num"></th></tr></thead>
        <tbody>${users.map((x) => html`
          <tr class="${x.active ? '' : 'inactive'}">
            <td class="strong">${x.name}${x.id === state.user.id ? html` <span class="pill">you</span>` : ''}</td>
            <td class="mono muted">${x.username}</td>
            <td><span class="role role-${x.role}">${x.role}</span></td>
            <td><span class="pill ${x.active ? 'st-ok' : 'st-out'}">${x.active ? 'active' : 'disabled'}</span></td>
            <td>${fmtDate(x.created_at)}</td>
            <td class="num actions"><button class="mini" data-edit="${x.id}">Edit</button></td>
          </tr>`)}</tbody>
      </table>`);
    mount(auditEl, html`
      <ul class="audit">${a.map((r) => html`
        <li><time>${fmtDateFull(r.created_at)}</time><span class="strong">${r.user_name ?? 'system'}</span><code>${r.action}</code><span class="muted">${r.detail}</span></li>`)}</ul>`);
  }

  function userForm(u) {
    const editing = !!u;
    const self = editing && u.id === state.user.id;
    const m = openModal(html`
      <form class="stack" novalidate autocomplete="off">
        <header class="modal-head"><h2>${editing ? 'Edit person' : 'Add person'}</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
        <label>Full name<input name="name" required maxlength="60" autofocus value="${u?.name ?? ''}"></label>
        ${editing ? '' : html`<label>Username<input name="username" required maxlength="32" autocapitalize="none" spellcheck="false" placeholder="letters, numbers, . - _"></label>`}
        <label>Role
          <select name="role" ${self ? raw('disabled') : ''}>
            ${Object.keys(ROLE_HELP).map((r) => html`<option value="${r}" ${u?.role === r ? raw('selected') : ''}>${r[0].toUpperCase() + r.slice(1)}</option>`)}
          </select>
        </label>
        <p class="hint" id="role-hint"></p>
        ${editing && !self ? html`<label class="check"><input type="checkbox" name="active" ${u.active ? raw('checked') : ''}> Can sign in</label>` : ''}
        ${editing && !self ? html`<p class="hint">Changes to role or access take effect immediately.</p>` : ''}
        ${editing ? '' : html`<p class="hint">Demo mode: no password needed.</p>`}
        <p class="form-error" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn primary" type="submit">${editing ? 'Save' : 'Add person'}</button></div>
      </form>`, { label: editing ? 'Edit person' : 'Add person' });
    const f = m.el.querySelector('form');
    const hint = () => { f.querySelector('#role-hint').textContent = ROLE_HELP[f.role.value]; };
    f.role.addEventListener('change', hint); hint();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = f.querySelector('.form-error');
      const body = { name: f.name.value, ...(self ? {} : { role: f.role.value }) };
      if (!editing) body.username = f.username.value;
      else if (f.active) body.active = f.active.checked;
      const btn = f.querySelector('[type=submit]'); btn.disabled = true;
      try {
        await api(editing ? `/users/${u.id}` : '/users', { method: editing ? 'PATCH' : 'POST', body });
        m.close(); toast(editing ? 'Saved' : 'Account created', 'ok'); load();
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; }
    });
  }

  view.querySelector('#new').addEventListener('click', () => userForm(null));
  listEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-edit]');
    if (b) userForm(users.find((x) => x.id === Number(b.dataset.edit)));
  });
  await load();
}
