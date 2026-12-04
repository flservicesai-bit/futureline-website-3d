import { api, html, mount, toast } from '../lib.js';

// Demo sign-in: one click per role (the real app uses a single password). Sign out comes back here.
const ROLE_LABEL = { owner: 'Owner', warehouse: 'Warehouse', sales: 'Sales' };
const ROLE_BLURB = {
  owner: 'Everything: products, costs, shipments, sales and profit',
  warehouse: 'Receive containers, track shipments, count and adjust stock',
  sales: 'Record sales and invoices, check what is in stock',
};

export async function renderLogin(app, onSuccess) {
  let accounts = [];
  try { ({ accounts } = await api('/demo')); } catch { accounts = Object.keys(ROLE_LABEL).map((role) => ({ role, name: ROLE_LABEL[role] })); }

  mount(app, html`
    <div class="login">
      <div class="login-bg" aria-hidden="true">
        <svg viewBox="0 0 1200 400" preserveAspectRatio="none"><path d="M0 330 220 170l130 90 190-190 170 150 110-80 380 190v70H0Z" fill="rgba(92,155,194,.16)"/><path d="M0 370 300 240l160 80 220-130 240 150 280-90v150H0Z" fill="rgba(92,155,194,.12)"/></svg>
      </div>
      <div class="login-card">
        <div class="login-brand">
          <svg viewBox="0 0 32 32" width="44" height="44" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#1a4775"/><path d="M6 23 13.5 10l4.5 7.5 2.5-4L26 23H6Z" fill="#fff"/></svg>
          <div><b>Trailhead Outdoor Supply</b><small>Stock · Shipments · Sales</small></div>
        </div>
        <h1>Sign in</h1>
        <p class="hint">Pick a role. No password in the demo: each role sees a different app, and you can switch any time with Sign out.</p>
        <div class="demo-box">
          ${accounts.map((a) => html`
            <button class="demo-acct" type="button" data-role="${a.role}">
              <span class="role role-${a.role}">${ROLE_LABEL[a.role]}</span>
              <span class="demo-name">${a.name}</span>
              <span class="demo-blurb">${ROLE_BLURB[a.role]}</span>
            </button>`)}
        </div>
        <p class="form-error" id="login-error" role="alert"></p>
      </div>
    </div>`);

  const errEl = app.querySelector('#login-error');
  const buttons = [...app.querySelectorAll('.demo-acct')];
  buttons[0]?.focus();
  buttons.forEach((b) => b.addEventListener('click', async () => {
    errEl.textContent = '';
    buttons.forEach((x) => { x.disabled = true; });
    try {
      onSuccess(await api('/login', { method: 'POST', body: { role: b.dataset.role } }));
    } catch (e) {
      errEl.textContent = e.message;
      buttons.forEach((x) => { x.disabled = false; });
      toast(e.message, 'error');
    }
  }));
}
