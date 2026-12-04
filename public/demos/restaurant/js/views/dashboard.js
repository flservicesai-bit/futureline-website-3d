import { api, html, mount, icon, omr, todayISO } from '../lib.js';

// Mirrors app/[locale]/(dashboard)/dashboard/page.tsx: green sales hero, three stat cards, two split bars.
export async function render(view) {
  let date = todayISO();

  async function draw() {
    const s = await api(`/reports/daily?date=${date}`);
    const pay = s.payments.cash + s.payments.card + s.payments.transfer;
    const cashPct = pay ? (s.payments.cash / pay) * 100 : 34;
    const cardPct = pay ? (s.payments.card / pay) * 100 : 33;
    const typeTotal = s.dine_in + s.takeaway;
    const dinePct = typeTotal ? (s.dine_in / typeTotal) * 100 : 50;
    mount(view, html`
      <div class="page-head">
        <h1>Dashboard</h1>
        <label class="date-pick">${icon('calendar', 14, 'muted')}<input type="date" id="d" value="${date}" max="${todayISO()}" aria-label="Date"></label>
      </div>
      <div class="hero-sales">
        <p class="hs-label">${date === todayISO() ? "Today's Sales" : 'Sales'}</p>
        <p class="hs-value">${omr(s.revenue)}</p>
        <p class="hs-sub">incl. VAT ${omr(s.vat)}</p>
      </div>
      <div class="stat3">
        <div class="stat"><span class="stat-ico blue">${icon('bag', 20)}</span><p class="stat-v">${s.orders}</p><p class="stat-l">Total Orders</p></div>
        <div class="stat"><span class="stat-ico purple">${icon('trend', 20)}</span><p class="stat-v">${omr(s.avg)}</p><p class="stat-l">Avg. Order Value</p></div>
        <div class="stat"><span class="stat-ico orange">${icon('clock', 20)}</span><p class="stat-v">${s.active}</p><p class="stat-l">Active Orders</p></div>
      </div>
      <div class="split2">
        <div class="card pad">
          <p class="card-k">Payments</p>
          <div class="bar"><span class="seg green" style="width:${cashPct}%"></span><span class="seg blue" style="width:${cardPct}%"></span><span class="seg purple" style="width:${100 - cashPct - cardPct}%"></span></div>
          <div class="kv"><span><i class="dot green"></i>Cash</span><b>${omr(s.payments.cash)}</b></div>
          <div class="kv"><span><i class="dot blue"></i>Card</span><b>${omr(s.payments.card)}</b></div>
          <div class="kv"><span><i class="dot purple"></i>Transfer</span><b>${omr(s.payments.transfer)}</b></div>
        </div>
        <div class="card pad">
          <p class="card-k">Order Types</p>
          <div class="bar"><span class="seg indigo" style="width:${dinePct}%"></span><span class="seg amber" style="width:${100 - dinePct}%"></span></div>
          <div class="kv"><span><i class="dot indigo"></i>${icon('dine', 12, 'muted')} Dine-In</span><b>${s.dine_in}</b></div>
          <div class="kv"><span><i class="dot amber"></i>${icon('bag', 12, 'muted')} Takeaway</span><b>${s.takeaway}</b></div>
          ${s.cancelled ? html`<div class="kv"><span><i class="dot red"></i>Cancelled</span><b>${s.cancelled}</b></div>` : ''}
        </div>
      </div>
      <div class="quick-links">
        <a class="ql" href="#/kitchen">${icon('kitchen', 18)} Kitchen Display</a>
        <a class="ql" href="#/pos">${icon('pos', 18)} New order</a>
        <a class="ql" href="#/reports">${icon('reports', 18)} Reports</a>
      </div>`);
    view.querySelector('#d').addEventListener('change', (e) => { date = e.target.value || todayISO(); draw(); });
  }
  await draw();
  return null;
}
