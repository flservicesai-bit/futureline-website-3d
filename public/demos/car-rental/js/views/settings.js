import { html, mount, card, cardHeader, badge, field, options, rerender, attempt, formData, toast } from '../lib.js';
import * as store from '../store.js';

/** Owner only: team and per-section access, alert timing, business info printed on contracts. */
export function settings(el) {
  const s = store.db();
  const me = store.me();
  const st = s.settings;
  const num = (name, label, val) => field(label, html`<input class="input" type="number" min="0" name="${name}" value="${val}">`);
  mount(el, html`<div class="wrap" style="max-width:56rem;margin:0">
    <div class="page-head"><h1>Settings</h1></div>
    ${card(html`${cardHeader('My passcode')}<p class="pad small muted">In the real system each person signs in with a private 6-digit passcode. Obvious codes are refused, no two people may share one, and five wrong tries lock that device out for 15 minutes. Passcodes are skipped in this demo.</p>`)}
    <div class="card">
      ${cardHeader('Team')}
      <ul class="list team">${s.users.map((u) => html`<li>
        <div style="min-width:10rem">
          <div class="team-name"><b>${u.name}</b>${badge(u.role === 'owner' ? 'Owner' : 'Staff', u.role === 'owner' ? 'info' : 'default')}${u.active ? '' : badge('Inactive', 'danger')}${u.id === me.id ? html`<span class="small muted">(you)</span>` : ''}</div>
          ${u.role === 'owner' ? html`<div class="small muted" style="margin-top:8px">Full access</div>` : html`<div class="toggles">${store.SECTIONS.map((sec) => html`
            <button type="button" class="toggle ${u.perms[sec] ? 'on' : ''}" aria-pressed="${u.perms[sec] ? 'true' : 'false'}" data-user="${u.id}" data-sec="${sec}">${u.perms[sec] ? '✓ ' : ''}${store.SECTION_LABEL[sec]}</button>`)}</div>`}
        </div>
        ${u.id !== me.id ? html`<button type="button" class="btn ${u.active ? 'btn-ghost' : 'btn-secondary'}" data-active="${u.id}" data-to="${u.active ? '0' : '1'}">${u.active ? 'Deactivate' : 'Activate'}</button>` : ''}
      </li>`)}</ul>
      <div class="pad" style="border-top:1px solid var(--z100)">
        <form class="form-row" id="uf" novalidate>
          ${field('Name', html`<input class="input" name="name" required>`, { required: true, cls: 'span-2' })}
          ${field('Role', html`<select class="input" name="role">${options([['staff', 'Staff'], ['owner', 'Owner']], 'staff')}</select>`)}
          <button class="btn btn-secondary" type="submit">+ Add person</button>
        </form>
        <p class="small muted" style="margin-top:8px">New staff start with no access until a section is switched on. Changes apply on their next tap: sign out and pick them on the sign-in screen to see it.</p>
        <div class="alert-box" id="uerr" hidden style="margin-top:10px"></div>
      </div>
    </div>
    <div class="card">
      ${cardHeader('Alert timing')}
      <form class="pad" id="af" novalidate>
        <p class="small muted" style="margin-bottom:12px">How far ahead each alarm warns you.</p>
        <div class="form-grid">
          ${num('alertLeadRentalDays', 'Bookings and returns (days ahead)', st.alertLeadRentalDays)}
          ${num('alertLeadDocumentDays', 'Registration, insurance and licence (days ahead)', st.alertLeadDocumentDays)}
          ${num('alertLeadServiceDays', 'Service by date (days ahead)', st.alertLeadServiceDays)}
          ${num('alertLeadServiceKm', 'Service by odometer (km ahead)', st.alertLeadServiceKm)}
          ${num('alertLeadTourDays', 'Tours (days ahead)', st.alertLeadTourDays)}
          ${num('turnaroundGapHours', 'Cleaning gap between rentals (hours)', st.turnaroundGapHours)}
        </div>
        <div style="margin-top:16px"><button class="btn btn-primary" type="submit">Save</button></div>
      </form>
    </div>
    <div class="card">
      ${cardHeader('Business info')}
      <form class="pad form-grid" id="bf" novalidate>
        ${field('Business name', html`<input class="input" name="businessName" value="${st.businessName}">`)}
        ${field('Business phone', html`<input class="input" name="businessPhone" dir="ltr" value="${st.businessPhone}">`)}
        <div class="span-2">${field('Business address', html`<input class="input" name="businessAddress" value="${st.businessAddress}">`)}</div>
        <div class="span-2">${field('Contract terms (printed on every contract)', html`<textarea class="input" name="contractTerms" rows="6">${st.contractTerms}</textarea>`)}</div>
        <div class="span-2"><button class="btn btn-primary" type="submit">Save</button></div>
      </form>
    </div>
  </div>`);

  el.querySelectorAll('.toggle').forEach((b) => b.addEventListener('click', () => {
    const u = s.users.find((x) => x.id === Number(b.dataset.user));
    attempt(() => store.setPermission(u.id, b.dataset.sec, !u.perms[b.dataset.sec]));
    rerender();
  }));
  el.querySelectorAll('[data-active]').forEach((b) => b.addEventListener('click', () => { attempt(() => store.setActive(b.dataset.active, b.dataset.to === '1')); rerender(); }));
  el.querySelector('#uf').addEventListener('submit', (e) => { e.preventDefault(); if (attempt(() => store.addUser(formData(e.target)), el.querySelector('#uerr'))) rerender(); });
  const saved = (e) => { e.preventDefault(); if (attempt(() => store.saveSettings(formData(e.target)))) { toast('Saved', 'ok'); rerender(); } };
  el.querySelector('#af').addEventListener('submit', saved);
  el.querySelector('#bf').addEventListener('submit', saved);
}
