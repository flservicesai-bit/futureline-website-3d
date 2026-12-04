import { api, html, mount, omr, money, parseMoney, icon, openModal, toast, fmtDate } from '../lib.js';

// Mirrors app/[locale]/(dashboard)/cash-register/page.tsx: open / close the drawer, expected vs counted cash, history.
export async function render(view) {
  let data = null;

  async function load() { data = await api('/register'); draw(); }

  const hrs = (iso) => { const h = Math.floor((Date.now() - Date.parse(iso)) / 3600000); return h < 1 ? '<1h' : `${h}h`; };

  function draw() {
    const c = data.current;
    mount(view, html`
      <div class="page-head"><h1>Cash Register</h1></div>
      ${c ? html`
        <div class="reg-open">
          <div class="reg-row">
            <div class="row gap">
              <span class="reg-ico">${icon('doorOpen', 24)}</span>
              <div><p class="reg-title">Register Open</p><p class="reg-sub">Opened by ${c.opened_by_name} — ${fmtDate(c.opened_at)}</p></div>
            </div>
            <div class="row gap wrap">
              <div class="r"><p class="reg-k">Opening Amount</p><p class="reg-v">${omr(c.opening)}</p></div>
              <div class="r"><p class="reg-k">Cash taken</p><p class="reg-v">${omr(c.cash_in)}</p></div>
              <span class="reg-hrs">${icon('clock', 14)} ${hrs(c.opened_at)}</span>
            </div>
          </div>
          <button type="button" class="btn btn-danger" id="close">${icon('doorClosed', 16)} Close Register</button>
        </div>` : html`
        <div class="reg-closed">
          ${icon('register', 48)}
          <p class="reg-title">Register Closed</p>
          <p class="muted small">Open the register to start taking payments</p>
          <button type="button" class="btn btn-green" id="open">${icon('doorOpen', 16)} Open Register</button>
        </div>`}
      <h2 class="sec-title">${icon('history', 20)} Session History</h2>
      ${!data.history.length ? html`<p class="muted">No sessions yet</p>` : html`
      <div class="stack">
        ${data.history.map((s) => html`
          <div class="card pad sess">
            <div>
              <p><b>${fmtDate(s.opened_at)} → ${fmtDate(s.closed_at)}</b></p>
              <p class="muted small">${s.opened_by_name}${s.closed_by_name ? ` → ${s.closed_by_name}` : ''}</p>
              ${s.notes ? html`<p class="muted small"><i>${s.notes}</i></p>` : ''}
            </div>
            <div class="sess-nums">
              <div><p class="reg-k">Opening</p><p>${omr(s.opening)}</p></div>
              <div><p class="reg-k">Expected</p><p>${omr(s.expected)}</p></div>
              <div><p class="reg-k">Actual</p><p>${omr(s.closing)}</p></div>
              <div><p class="reg-k">Diff</p><p class="diff ${s.difference === 0 ? 'zero' : s.difference > 0 ? 'over' : 'short'}">${s.difference > 0 ? '+' : ''}${omr(s.difference)}</p></div>
            </div>
          </div>`)}
      </div>`}`);
  }

  function amountModal(kind) {
    const c = data.current;
    const expected = c ? c.opening + c.cash_in : 0;
    const m = openModal(html`
      <form id="f" novalidate>
        <div class="modal-head"><h3>${kind === 'open' ? 'Open Register' : 'Close Register'}</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
        ${kind === 'close' ? html`<div class="kv"><span>Expected in drawer</span><b>${omr(expected)}</b></div><p class="muted small">Opening float plus cash payments since the register opened.</p>` : ''}
        <label class="field-label" for="a">${kind === 'open' ? 'Opening amount (OMR)' : 'Counted cash (OMR)'}</label>
        <input id="a" class="input big-num" inputmode="decimal" value="${kind === 'open' ? '20.000' : money(expected).replace(/,/g, '')}" autocomplete="off">
        ${kind === 'close' ? html`<label class="field-label" for="nt">Notes</label><input id="nt" class="input" maxlength="120" autocomplete="off">` : ''}
        <p class="form-error" id="err" role="alert"></p>
        <div class="modal-actions"><button type="button" class="btn btn-outline" data-close>Cancel</button><button type="submit" class="btn ${kind === 'open' ? 'btn-green' : 'btn-danger'}">${kind === 'open' ? 'Open' : 'Close'} Register</button></div>
      </form>`, { size: 'sm', label: 'Cash register' });
    const f = m.el.querySelector('#f');
    f.a.select();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = parseMoney(f.a.value);
      try {
        if (kind === 'open') await api('/register/open', { method: 'POST', body: { opening: v } });
        else {
          const s = await api('/register/close', { method: 'POST', body: { closing: v, notes: f.nt.value } });
          toast(s.difference === 0 ? 'Register closed — drawer balanced' : `Register closed — ${s.difference > 0 ? 'over' : 'short'} by ${omr(Math.abs(s.difference))}`, s.difference === 0 ? 'success' : 'info');
        }
        m.close(); load();
      } catch (err) { f.querySelector('#err').textContent = err.message; }
    });
  }

  view.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 'open') amountModal('open');
    if (b.id === 'close') amountModal('close');
  });
  await load();
  return null;
}
