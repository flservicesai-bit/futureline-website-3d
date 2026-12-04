import { api, html, mount, omr, icon, todayISO, daysAgoISO } from '../lib.js';

// Mirrors app/[locale]/(dashboard)/reports/page.tsx: Daily Summary, Range Summary (daily trend), Top Selling Items.
let tab = 'daily';
const fmtDay = (ymd) => new Date(ymd + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

export async function render(view) {
  let date = todayISO();
  let start = daysAgoISO(6), end = todayISO();

  const statCards = (s) => html`
    <div class="stat4">
      ${[['Revenue', omr(s.revenue), 'cash', 'green'], ['Order Count', s.orders, 'bag', 'blue'], ['Avg Order Value', omr(s.avg), 'trend', 'purple'], ['VAT', omr(s.vat), 'reports', 'orange']]
        .map(([l, v, ic, c]) => html`<div class="stat row-stat"><span class="stat-ico ${c}">${icon(ic, 20)}</span><div><p class="stat-l">${l}</p><p class="stat-v">${v}</p></div></div>`)}
    </div>`;

  const breakdown = (s) => {
    const pay = s.payments.cash + s.payments.card + s.payments.transfer || 1;
    const types = s.dine_in + s.takeaway || 1;
    return html`
    <div class="split2">
      <div class="card pad">
        <h2 class="card-h">Sales by Payment Method</h2>
        ${[['cash', 'Cash', 'green'], ['card', 'Card', 'blue'], ['transfer', 'Transfer', 'purple']].map(([k, l, c]) => html`
          <div class="hbar"><div class="kv"><span><i class="dot ${c}"></i>${l}</span><b>${omr(s.payments[k])}</b></div>
          <div class="bar thin"><span class="seg ${c}" style="width:${(s.payments[k] / pay) * 100}%"></span></div></div>`)}
      </div>
      <div class="card pad">
        <h2 class="card-h">Order Types</h2>
        ${[['dine_in', 'Dine-In', 'indigo'], ['takeaway', 'Takeaway', 'amber']].map(([k, l, c]) => html`
          <div class="hbar"><div class="kv"><span><i class="dot ${c}"></i>${l}</span><b>${s[k]} orders</b></div>
          <div class="bar thin"><span class="seg ${c}" style="width:${(s[k] / types) * 100}%"></span></div></div>`)}
        ${s.cancelled ? html`<p class="muted small">${s.cancelled} cancelled</p>` : ''}
      </div>
    </div>`;
  };

  async function draw() {
    let body;
    if (tab === 'daily') {
      const s = await api(`/reports/daily?date=${date}`);
      body = html`${statCards(s)}${breakdown(s)}`;
    } else if (tab === 'range') {
      const r = await api(`/reports/range?start=${start}&end=${end}`);
      const max = Math.max(1, ...r.days.map((d) => d.revenue));
      body = html`${statCards(r.totals)}
        <div class="card pad">
          <h2 class="card-h">Daily Revenue Trend</h2>
          ${!r.days.length ? html`<p class="muted">No data for this period</p>` : html`
          <div class="trend">
            ${r.days.map((d) => html`<div class="trend-row"><span class="trend-d">${fmtDay(d.date)}</span>
              <div class="trend-bar"><span style="width:${(d.revenue / max) * 100}%"></span></div>
              <span class="trend-v">${omr(d.revenue)}</span><span class="trend-n muted small">${d.orders}</span></div>`)}
          </div>`}
        </div>
        ${breakdown(r.totals)}`;
    } else {
      const rows = await api(`/reports/top-items?start=${start}&end=${end}`);
      const max = Math.max(1, ...rows.map((x) => x.qty));
      body = html`
        <div class="card">
          ${!rows.length ? html`<p class="muted pad">No data for this period</p>` : html`
          <table class="tbl top-tbl">
            <thead><tr><th>#</th><th>Item</th><th class="r">Qty sold</th><th class="r hide-xs">Revenue</th></tr></thead>
            <tbody>${rows.map((x, i) => html`<tr><td class="muted">${i + 1}</td><td><b>${x.name}</b><div class="bar thin"><span class="seg blue" style="width:${(x.qty / max) * 100}%"></span></div></td><td class="r">${x.qty}</td><td class="r hide-xs">${omr(x.revenue)}</td></tr>`)}</tbody>
          </table>`}
        </div>`;
    }
    const isRange = tab !== 'daily';
    mount(view, html`
      <div class="page-head"><h1>Reports</h1></div>
      <div class="seg-tabs">
        <button type="button" class="${tab === 'daily' ? 'on' : ''}" data-tab="daily">${icon('reports', 16)} Daily Summary</button>
        <button type="button" class="${tab === 'range' ? 'on' : ''}" data-tab="range">${icon('calendar', 16)} Range Summary</button>
        <button type="button" class="${tab === 'top' ? 'on' : ''}" data-tab="top">${icon('trend', 16)} Top Selling Items</button>
      </div>
      <div class="filters">
        ${isRange ? html`
          <div class="presets">
            ${[['Today', 0], ['Last 7 Days', 6], ['Last 14 Days', 13]].map(([l, n]) => html`<button type="button" class="btn btn-outline sm ${start === daysAgoISO(n) && end === todayISO() ? 'on' : ''}" data-preset="${n}">${l}</button>`)}
          </div>
          <label class="date-pick">From <input type="date" id="s" value="${start}" max="${end}"></label>
          <label class="date-pick">To <input type="date" id="e" value="${end}" min="${start}" max="${todayISO()}"></label>`
        : html`<label class="date-pick">${icon('calendar', 14, 'muted')} Select Date <input type="date" id="d" value="${date}" max="${todayISO()}"></label>`}
      </div>
      ${body}
      <p class="muted small foot-note">Demo history covers the last 14 days. Reports include orders you place in this demo.</p>`);
  }

  view.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; draw(); }
    if (b.dataset.preset) { start = daysAgoISO(+b.dataset.preset); end = todayISO(); draw(); }
  });
  view.addEventListener('change', (e) => {
    if (e.target.id === 'd') date = e.target.value || todayISO();
    if (e.target.id === 's' && e.target.value) start = e.target.value;
    if (e.target.id === 'e' && e.target.value) end = e.target.value;
    if (start > end) [start, end] = [end, start];
    draw();
  });
  await draw();
  return null;
}
