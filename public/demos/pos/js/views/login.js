import { api, html, mount, toast } from '../lib.js';

// Demo sign-in: no passwords, one click per role. Sign out comes back here to switch role.
const ROLE_LABEL = { owner: 'Owner', cashier: 'Cashier', viewer: 'Viewer' };
const ROLE_BLURB = {
  owner: 'Everything: sales, stock, refunds, team, profit reports',
  cashier: 'Sell and see own orders. 10% discount cap',
  viewer: 'Read-only dashboards, orders and stock',
};

export async function renderLogin(app, onSuccess) {
  let demo = { accounts: [] };
  try { demo = await api('/demo'); } catch { /* fall back to plain role buttons */ }
  const accounts = demo.accounts.length ? demo.accounts : Object.keys(ROLE_LABEL).map((role) => ({ role, name: null }));

  mount(app, html`
    <div class="login">
      <section class="login-art" aria-hidden="true">
        <div class="steam"></div>
        <h1>Luban<br><em>Coffee &amp; Bakery</em></h1>
        <p>Point of sale, inventory and live reports.</p>
        <div class="login-receipt">
          <div>1 × Karak Chai <b>0.500</b></div>
          <div>2 × Butter Croissant <b>1.400</b></div>
          <div class="sep"></div>
          <div><b>Total</b> <b>OMR 1.900</b></div>
        </div>
      </section>
      <section class="login-panel">
        <div class="login-intro">
          <h2>Sign in</h2>
          <p class="hint">Pick a role to sign in. No password needed: each role sees a different app, and you can switch any time with Sign out.</p>
        </div>
        <div class="demo-box">
          <div class="demo-title">Sign in as <span>one click</span></div>
          ${accounts.map((a) => html`
            <button class="demo-acct" type="button" data-role="${a.role}">
              <span class="role role-${a.role}">${ROLE_LABEL[a.role]}</span>
              <span class="demo-name">${a.name ? a.name : `No active ${ROLE_LABEL[a.role]}`}</span>
              <span class="demo-blurb">${ROLE_BLURB[a.role]}</span>
            </button>`)}
        </div>
        <p class="form-error" id="login-error" role="alert"></p>
      </section>
    </div>`);

  const errEl = app.querySelector('#login-error');
  const buttons = [...app.querySelectorAll('.demo-acct')];
  buttons[0]?.focus();

  async function signIn(role) {
    errEl.textContent = '';
    buttons.forEach((b) => { b.disabled = true; });
    try {
      onSuccess(await api('/login', { method: 'POST', body: { role } }));
    } catch (e) {
      errEl.textContent = e.message;
      buttons.forEach((b) => { b.disabled = false; });
      if (e.status !== 409) toast(e.message, 'error');
    }
  }
  buttons.forEach((b) => b.addEventListener('click', () => signIn(b.dataset.role)));
}
