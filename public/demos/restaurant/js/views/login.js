import { api, html, mount, icon, toast } from '../lib.js';

// The product signs staff in with a 6-digit PIN per branch. The demo swaps the numpad for one click per role.
const BLURB = {
  owner: 'Everything: dashboard, menu, tables, register, reports, cancellations',
  cashier: 'Take orders, close bills, run the cash register',
  waiter: 'Take dine-in and takeaway orders, watch tables',
  kitchen_staff: 'Kitchen display: confirm, cook and bump orders',
};
const ICON = { owner: 'dashboard', cashier: 'register', waiter: 'dine', kitchen_staff: 'kitchen' };

export async function renderLogin(app, onSuccess) {
  const { accounts } = await api('/demo');
  mount(app, html`
    <div class="login">
      <div class="login-inner">
        <div class="login-head">
          <h1>Restaurant POS</h1>
          <p>Ember &amp; Olive Kitchen · sign in to start a shift</p>
        </div>
        <div class="login-card">
          <label class="field-label">${icon('building', 14, 'tint')} Select Branch</label>
          <select class="input" aria-label="Branch"><option>Ember &amp; Olive — Main Branch</option></select>
          <div class="login-lock">
            <span class="lock-dot">${icon('lock', 20)}</span>
            <p>Staff normally enter a 6-digit PIN.<br>In this demo, pick who you are:</p>
          </div>
          <div class="role-list">
            ${accounts.map((a) => html`
              <button class="role-btn" type="button" data-role="${a.role}">
                <span class="role-ico role-${a.role}">${icon(ICON[a.role], 20)}</span>
                <span class="role-text">
                  <span class="role-top"><b>${a.label}</b><span class="muted">${a.name}</span></span>
                  <span class="role-blurb">${BLURB[a.role]}</span>
                </span>
                ${icon('chevRight', 18, 'muted')}
              </button>`)}
          </div>
          <p class="login-tip">Tip: open the Kitchen Display in a second tab, then place an order from the POS and watch it arrive.</p>
        </div>
      </div>
    </div>`);
  const buttons = [...app.querySelectorAll('.role-btn')];
  buttons[0]?.focus();
  buttons.forEach((b) => b.addEventListener('click', async () => {
    buttons.forEach((x) => { x.disabled = true; });
    try { onSuccess(await api('/login', { method: 'POST', body: { role: b.dataset.role } })); }
    catch (e) { toast(e.message, 'error'); buttons.forEach((x) => { x.disabled = false; }); }
  }));
}
