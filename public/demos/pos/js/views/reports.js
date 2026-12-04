import { api, html, raw, mount, state, can, money, omr, fmtDay } from '../lib.js';

export async function render(view) {
  const profit = can('reports.profit');
  let days = 7;

  mount(view, html`
    <section class="page">
      <header class="page-head">
        <div><h1>Reports</h1><p class="sub">${profit ? 'Sales and profit' : 'Sales overview (read-only)'} · times in Muscat</p></div>
        <div class="seg small" role="radiogroup" aria-label="Date range">
          ${[7, 14, 30].map((d) => html`<button role="radio" data-days="${d}" class="${d === days ? 'on' : ''}" aria-checked="${d === days}">${d} days</button>`)}
        </div>
      </header>
      <div id="body"></div>
    </section>`);
  const body = view.querySelector('#body');

  async function load() {
    const s = await api('/reports/summary?days=' + days);
    view.querySelectorAll('[data-days]').forEach((b) => {
      const on = Number(b.dataset.days) === days;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    });
    const max = Math.max(...s.daily.map((d) => d.revenue), 1);
    const topMax = Math.max(...s.top_products.map((p) => p.qty), 1);
    const catTotal = s.categories.reduce((a, c) => a + c.sales, 0) || 1;
    const payTotal = s.payments.reduce((a, p) => a + p.amount, 0) || 1;
    const pay = (m) => s.payments.find((p) => p.method === m) || { amount: 0, n: 0 };
    const todayStr = s.daily[s.daily.length - 1].date;

    mount(body, html`
      <div class="kpis">
        <div class="kpi hero"><span class="kpi-l">Today’s sales</span><span class="kpi-v">${omr(s.today.revenue)}</span><span class="kpi-s">${s.today.orders} orders · ${s.today.items} items</span></div>
        <div class="kpi"><span class="kpi-l">Average ticket</span><span class="kpi-v">${omr(s.today.avg_ticket)}</span><span class="kpi-s">today</span></div>
        ${profit
          ? html`<div class="kpi"><span class="kpi-l">Gross profit today</span><span class="kpi-v">${omr(s.today.profit)}</span><span class="kpi-s">after VAT &amp; cost of goods</span></div>`
          : html`<div class="kpi"><span class="kpi-l">Last ${days} days</span><span class="kpi-v">${omr(s.range.revenue)}</span><span class="kpi-s">${s.range.orders} orders</span></div>`}
        <div class="kpi"><span class="kpi-l">Refunds · ${days} days</span><span class="kpi-v">${omr(s.refunds.amount)}</span><span class="kpi-s">${s.refunds.n} order${s.refunds.n === 1 ? '' : 's'}</span></div>
      </div>

      <div class="grid-2">
        <div class="card pad span-2">
          <div class="card-head"><h3>Daily sales</h3>
            <span class="muted">${omr(s.range.revenue)} · ${s.range.orders} orders${profit ? html` · profit ${omr(s.range.profit)}` : ''}</span></div>
          <div class="bars ${days > 14 ? 'dense' : ''}" role="img" aria-label="Bar chart of daily sales for the last ${days} days">
            ${s.daily.map((d) => html`
              <div class="bar-col ${d.date === todayStr ? 'today' : ''}" title="${fmtDay(d.date)} — ${omr(d.revenue)} · ${d.orders} orders${profit ? ` · profit ${omr(d.profit)}` : ''}">
                <span class="bar-val">${d.revenue ? (d.revenue / 1000).toFixed(0) : ''}</span>
                <div class="bar-track"><div class="bar" style="height:${Math.max((d.revenue / max) * 100, d.revenue ? 2 : 0)}%"></div></div>
                <span class="bar-lbl">${fmtDay(d.date)}</span>
              </div>`)}
          </div>
        </div>

        <div class="card pad">
          <div class="card-head"><h3>Best sellers</h3><span class="muted">units</span></div>
          ${s.top_products.length ? s.top_products.map((p) => html`
            <div class="rank"><span class="rank-n"><span aria-hidden="true">${p.emoji}</span> ${p.name}</span>
              <span class="rank-bar"><i style="width:${(p.qty / topMax) * 100}%"></i></span><b>${p.qty}</b></div>`) : html`<p class="muted">No sales yet.</p>`}
        </div>

        <div class="card pad">
          <div class="card-head"><h3>Payment mix</h3></div>
          <div class="split" role="img" aria-label="Cash ${Math.round((pay('cash').amount / payTotal) * 100)} percent, card ${Math.round((pay('card').amount / payTotal) * 100)} percent">
            <i class="cash" style="width:${(pay('cash').amount / payTotal) * 100}%"></i><i class="card" style="width:${(pay('card').amount / payTotal) * 100}%"></i>
          </div>
          <div class="legend">
            <div><span class="dot cash"></span>Cash <b>${omr(pay('cash').amount)}</b> <small>${pay('cash').n} orders</small></div>
            <div><span class="dot card"></span>Card <b>${omr(pay('card').amount)}</b> <small>${pay('card').n} orders</small></div>
          </div>
          <div class="card-head sp"><h3>By category</h3></div>
          ${s.categories.map((c) => html`
            <div class="rank"><span class="rank-n">${c.name}</span><span class="rank-bar alt"><i style="width:${(c.sales / catTotal) * 100}%"></i></span><b>${Math.round((c.sales / catTotal) * 100)}%</b></div>`)}
        </div>

        <div class="card pad">
          <div class="card-head"><h3>Running low</h3><span class="muted">restock soon</span></div>
          ${s.low_stock.length ? s.low_stock.map((p) => html`
            <div class="low-row"><span><span aria-hidden="true">${p.emoji}</span> ${p.name}</span>
              <span class="pill ${p.stock < 1 ? 'st-out' : 'st-low'}">${p.stock < 1 ? 'Out' : p.stock + ' left'}</span></div>`) : html`<p class="muted">Everything is well stocked.</p>`}
        </div>
      </div>`);
  }

  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-days]');
    if (b) { days = Number(b.dataset.days); load(); }
  });
  await load();
}
