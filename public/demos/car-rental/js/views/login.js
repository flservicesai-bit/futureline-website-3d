import { html, mount, icon, badge } from '../lib.js';
import * as store from '../store.js';

/* The real system signs in with a 6-digit passcode that identifies the person.
 * The demo skips the passcode: pick a person, and you get exactly what their access allows. */
function blurb(u) {
  if (u.role === 'owner') return 'Everything, plus team access, settings and deletions';
  const on = store.SECTIONS.filter((s) => u.perms[s]).map((s) => store.SECTION_LABEL[s]);
  return on.length ? `Staff · ${on.join(', ')}` : 'Staff · no sections switched on yet';
}

export function renderLogin(app, onPick) {
  const users = store.db().users.filter((u) => u.active);
  const emblem = (size) => html`<span class="emblem">${icon('guides', size)}</span>`;
  mount(app, html`
    <div class="login">
      <section class="login-art" aria-hidden="true">
        <span class="wordmark">${emblem(26)}<span><span class="wm-name">Wadi Drive</span><span class="wm-tag">CAR RENTAL</span></span></span>
        <div>
          <div class="login-big-emblem">${icon('guides', 84)}</div>
          <h1>Every car, every contract, every rial.</h1>
          <span class="rule"></span>
        </div>
        <p>Wadi Drive Car Rental · sedans, SUVs and 4×4s · Muscat</p>
      </section>
      <section class="login-panel">
        <div class="login-box">
          <div class="login-mobile-brand"><span class="wordmark">${emblem(20)}<span><span class="wm-name">Wadi Drive</span><span class="wm-tag">CAR RENTAL</span></span></span></div>
          <h2>Sign in</h2>
          <p>Pick a person to sign in as. Each one sees a different app.</p>
          ${users.map((u) => html`
            <button type="button" class="acct" data-id="${u.id}">
              <b>${u.name}</b>
              <small>${blurb(u)}</small>
              ${badge(u.role === 'owner' ? 'Owner' : 'Staff', u.role === 'owner' ? 'info' : 'default')}
            </button>`)}
          <p class="login-note">In the real system each person signs in with their own 6-digit passcode. The owner decides which sections each staff member can open (Settings → Team), and you can switch person any time with Sign out.</p>
        </div>
      </section>
    </div>`);
  app.querySelectorAll('.acct').forEach((b) => b.addEventListener('click', () => onPick(Number(b.dataset.id))));
  app.querySelector('.acct')?.focus();
}
