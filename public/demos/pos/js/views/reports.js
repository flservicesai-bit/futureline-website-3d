import { api, html, raw, esc, mount, state, can, money, omr, fmtDay, fmtDate, orderNo, icon, debounce } from '../lib.js';

// Owner / Viewer home: an Apple-style dashboard. Every number comes from the in-browser store.
const C = { blue: '#0071e3', green: '#34c759', orange: '#ff9f0a', red: '#ff3b30', purple: '#af52de', teal: '#30b0c7', pink: '#ff2d55', indigo: '#5856d6' };
const CAT_COLORS = [C.blue, C.orange, C.green, C.purple, C.teal, C.pink, C.indigo];
const RING = [
  { stroke: '#fa114f', ink: '#e0104a' }, // Activity-ring hues, with a darker ink for text on white
  { stroke: '#8ee000', ink: '#4f9a00' },
  { stroke: '#00d4f0', ink: '#0097b0' },
];

const n0 = (v) => v.toLocaleString('en-US');
const short = (b) => (b / 1000).toLocaleString('en-US', { maximumFractionDigits: b >= 100000 ? 0 : 1 });
const pct = (a, b) => (b ? (a - b) / b * 100 : null);

function delta(cur, prev, label) {
  const d = pct(cur, prev);
  if (d == null) return html`<span class="delta flat" title="No earlier data to compare">—</span>`;
  const cls = Math.abs(d) < 0.5 ? 'flat' : d > 0 ? 'up' : 'down';
  const arrow = cls === 'up' ? '↑' : cls === 'down' ? '↓' : '';
  return html`<span class="delta ${cls}" title="${label}">${arrow} ${Math.abs(d).toFixed(1)}%</span>`;
}

/* smooth path through points; control points are clamped so the curve never overshoots the plot */
function smooth(pts, yMin, yMax) {
  if (pts.length < 2) return '';
  const cl = (y) => Math.min(Math.max(y, yMin), yMax);
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, cl(p1[1] + (p2[1] - p0[1]) / 6)];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, cl(p2[1] - (p3[1] - p1[1]) / 6)];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

function sparkline(values, color, id) {
  const W = 200, H = 40, max = Math.max(...values, 1);
  const pts = values.map((v, i) => [values.length > 1 ? (i / (values.length - 1)) * W : W / 2, H - 3 - (Math.max(v, 0) / max) * (H - 8)]);
  const line = smooth(pts, 2, H - 3);
  return raw(`<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    <path d="${line} L${W},${H} L0,${H} Z" fill="url(#${id})"/>
    <path d="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`);
}

const muscatHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Muscat', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
const greeting = () => { const h = muscatHour(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const todayLong = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Muscat', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
const hr = (h) => `${((h + 11) % 12) + 1}${h % 24 < 12 ? 'am' : 'pm'}`;

export async function render(view) {
  const profit = can('reports.profit');
  let days = 7;
  let s = null;
  const first = state.user.name.split(' ')[0];

  mount(view, html`
    <section class="page">
      <header class="db-head">
        <div>
          <div class="db-eyebrow">${todayLong()}</div>
          <h1>${greeting()}, ${first}</h1>
          <p class="sub">${profit ? 'Sales and profit' : 'Sales overview, read-only'} for ${state.config.store_name} · Muscat time</p>
        </div>
        <div class="seg small" role="radiogroup" aria-label="Date range">
          ${[7, 14, 30].map((d) => html`<button role="radio" data-days="${d}" class="${d === days ? 'on' : ''}" aria-checked="${d === days}">${d} days</button>`)}
        </div>
      </header>
      <div id="body"></div>
    </section>`);
  const body = view.querySelector('#body');

  async function load() {
    const [sum, recent] = await Promise.all([api('/reports/summary?days=' + days), api('/orders?limit=6')]);
    s = sum;
    view.querySelectorAll('[data-days]').forEach((b) => {
      const on = Number(b.dataset.days) === days;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    });

    const d = s.daily;
    const yday = d[d.length - 2] || { revenue: 0, orders: 0 };
    const avgRev = s.range.revenue / days;
    const avgOrd = s.range.orders / days;
    const payTotal = s.payments.reduce((a, p) => a + p.amount, 0) || 1;
    const pay = (m) => s.payments.find((p) => p.method === m) || { amount: 0, n: 0 };
    const share = (m) => Math.round((pay(m).amount / payTotal) * 100);
    const catTotal = s.categories.reduce((a, c) => a + c.sales, 0) || 1;
    const topMax = Math.max(...s.top_products.map((p) => p.qty), 1);
    const open = s.hourly.slice(6, 23); // 6am – 10pm
    const hourMax = Math.max(...open.map((h) => h.revenue), 1);
    const peak = open.reduce((a, h) => (h.revenue > a.revenue ? h : a), open[0]);
    const margin = profit && s.range.revenue ? (s.range.profit / s.range.revenue) * 100 : 0;

    // Activity rings: today against this range's daily average
    const rings = [
      { label: 'Sales', v: s.today.revenue, goal: avgRev, show: `${money(s.today.revenue)} of ${money(Math.round(avgRev))} OMR` },
      { label: 'Orders', v: s.today.orders, goal: avgOrd, show: `${s.today.orders} of ${Math.round(avgOrd)} orders` },
      { label: 'Avg ticket', v: s.today.avg_ticket, goal: s.range.avg_ticket, show: `${money(s.today.avg_ticket)} of ${money(s.range.avg_ticket)} OMR` },
    ];
    const R = [72, 52, 32];

    // category donut
    let acc = 0;
    const circ = 2 * Math.PI * 58;
    const arcs = s.categories.map((c, i) => {
      const frac = c.sales / catTotal;
      const seg = `<circle class="seg-arc" cx="75" cy="75" r="58" stroke="${CAT_COLORS[i % CAT_COLORS.length]}" stroke-dasharray="${Math.max(frac * circ - 3, 0.1).toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-acc * circ).toFixed(2)}"><title>${esc(c.name)} · ${Math.round(frac * 100)}%</title></circle>`;
      acc += frac;
      return seg;
    }).join('');

    mount(body, html`
      <div class="db-grid">
        <div class="db-card kpi2 c3" style="--d:0">
          <div class="kpi2-top"><span class="kpi2-l"><span class="kpi2-ic" style="background:${C.blue}">${icon('trend', 15)}</span>Today</span>${delta(s.today.revenue, yday.revenue, 'vs yesterday')}</div>
          <div class="kpi2-v"><small>OMR</small>${money(s.today.revenue)}</div>
          <div class="kpi2-s">${s.today.orders} orders · ${s.today.items} items</div>
          ${sparkline(d.map((x) => x.revenue), C.blue, 'sp1')}
        </div>
        <div class="db-card kpi2 c3" style="--d:1">
          <div class="kpi2-top"><span class="kpi2-l"><span class="kpi2-ic" style="background:${C.indigo}">${icon('reports', 15)}</span>Revenue · ${days} days</span>${delta(s.range.revenue, s.prev.revenue, `vs previous ${days} days`)}</div>
          <div class="kpi2-v"><small>OMR</small>${money(s.range.revenue)}</div>
          <div class="kpi2-s">${s.prev.revenue ? `vs previous ${days} days` : 'no earlier period to compare'}</div>
          ${sparkline(d.map((x) => x.revenue), C.indigo, 'sp2')}
        </div>
        <div class="db-card kpi2 c3" style="--d:2">
          <div class="kpi2-top"><span class="kpi2-l"><span class="kpi2-ic" style="background:${C.orange}">${icon('receiptIc', 15)}</span>Orders · ${days} days</span>${delta(s.range.orders, s.prev.orders, `vs previous ${days} days`)}</div>
          <div class="kpi2-v">${n0(s.range.orders)}</div>
          <div class="kpi2-s">average ticket ${omr(s.range.avg_ticket)}</div>
          ${sparkline(d.map((x) => x.orders), C.orange, 'sp3')}
        </div>
        ${profit ? html`
        <div class="db-card kpi2 c3" style="--d:3">
          <div class="kpi2-top"><span class="kpi2-l"><span class="kpi2-ic" style="background:${C.green}">${icon('leaf', 15)}</span>Profit · ${days} days</span><span class="delta flat" title="Gross margin">${margin.toFixed(0)}% margin</span></div>
          <div class="kpi2-v"><small>OMR</small>${money(s.range.profit)}</div>
          <div class="kpi2-s">gross, after VAT &amp; cost of goods</div>
          ${sparkline(d.map((x) => x.profit), C.green, 'sp4')}
        </div>` : html`
        <div class="db-card kpi2 c3" style="--d:3">
          <div class="kpi2-top"><span class="kpi2-l"><span class="kpi2-ic" style="background:${C.red}">${icon('x', 15)}</span>Refunds · ${days} days</span></div>
          <div class="kpi2-v"><small>OMR</small>${money(s.refunds.amount)}</div>
          <div class="kpi2-s">${s.refunds.n} order${s.refunds.n === 1 ? '' : 's'} refunded</div>
        </div>`}

        <div class="db-card c8" style="--d:4">
          <div class="db-card-head">
            <div><h3>Revenue</h3><p class="muted">${omr(s.range.revenue)} over ${days} days${profit ? html` · profit ${omr(s.range.profit)}` : ''}</p></div>
            <div class="legend-inline"><span><i class="dot" style="background:${C.blue}"></i>Revenue</span>${profit ? html`<span><i class="dot" style="background:${C.green}"></i>Profit</span>` : ''}</div>
          </div>
          <div class="chart" id="chart" role="img" aria-label="Line chart of daily revenue for the last ${days} days"></div>
        </div>

        <div class="db-card c4" style="--d:5">
          <div class="db-card-head"><div><h3>Today’s rings</h3><p class="muted">Today against your ${days}-day daily average</p></div></div>
          <div class="rings">
            <svg viewBox="0 0 170 170" aria-hidden="true">
              ${raw(rings.map((r, i) => {
                const c = 2 * Math.PI * R[i];
                const f = r.goal ? Math.min(r.v / r.goal, 1) : 0;
                return `<circle class="track" cx="85" cy="85" r="${R[i]}" stroke="${RING[i].stroke}"/>
                  <circle class="arc" cx="85" cy="85" r="${R[i]}" stroke="${RING[i].stroke}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${c.toFixed(2)}" data-off="${(c * (1 - f)).toFixed(2)}"/>`;
              }).join(''))}
            </svg>
            <div class="ring-legend">
              ${rings.map((r, i) => html`<div><span style="color:${RING[i].ink}">${r.label}</span><b>${r.goal ? Math.round((r.v / r.goal) * 100) : 0}%</b><small>${r.show}</small></div>`)}
            </div>
          </div>
        </div>

        <div class="db-card c5" style="--d:6">
          <div class="db-card-head"><h3>${icon('star', 18)} Best sellers</h3><span class="muted">units · ${days} days</span></div>
          <div class="best">
            ${s.top_products.length ? s.top_products.map((p, i) => html`
              <div class="best-row">
                <span class="best-n">${i + 1}</span>
                <span class="best-emo" aria-hidden="true">${p.emoji}</span>
                <span class="best-name">${p.name}<span class="rank-bar"><i style="width:${(p.qty / topMax) * 100}%;background:${i === 0 ? C.orange : C.blue}"></i></span></span>
                <span class="best-q">${p.qty}<small>${omr(p.sales)}</small></span>
              </div>`) : html`<p class="muted">No sales yet.</p>`}
          </div>
        </div>

        <div class="db-card c4" style="--d:7">
          <div class="db-card-head"><h3>By category</h3><span class="muted">share of sales</span></div>
          <div class="donut-wrap">
            <div class="donut">
              <svg viewBox="0 0 150 150" aria-hidden="true">${raw(arcs)}</svg>
              <div class="donut-c"><b>${short(catTotal)}</b><small>OMR</small></div>
            </div>
            <div class="legend2">
              ${s.categories.map((c, i) => html`<div><i class="dot" style="background:${CAT_COLORS[i % CAT_COLORS.length]}"></i>${c.name}<b>${Math.round((c.sales / catTotal) * 100)}%</b></div>`)}
            </div>
          </div>
        </div>

        <div class="db-card c3" style="--d:8">
          <div class="db-card-head"><h3>Payments</h3></div>
          <div class="paymix">
            <div class="paymix-bar">
              <i style="width:${share('card')}%;background:${C.blue}"></i>
              <i style="width:${share('cash')}%;background:${C.orange};animation-delay:.15s"></i>
            </div>
            <div class="paymix-row"><span><i class="dot card"></i>Card</span><b>${share('card')}%</b><small>${omr(pay('card').amount)} · ${pay('card').n} orders</small></div>
            <div class="paymix-row"><span><i class="dot cash"></i>Cash</span><b>${share('cash')}%</b><small>${omr(pay('cash').amount)} · ${pay('cash').n} orders</small></div>
          </div>
        </div>

        <div class="db-card c5" style="--d:9">
          <div class="db-card-head"><div><h3>${icon('clock', 18)} Busiest hours</h3><p class="muted">${peak && peak.revenue ? `Peak ${hr(peak.hour)}–${hr(peak.hour + 1)} · ${peak.orders} orders · ${omr(peak.revenue)}` : 'No sales in range'}</p></div></div>
          <div class="hours" style="--n:${open.length}">
            ${open.map((h, k) => html`<div class="hour ${peak && h.hour === peak.hour && h.revenue ? 'peak' : ''}" title="${hr(h.hour)} · ${omr(h.revenue)} · ${h.orders} orders" style="--v:${(h.revenue / hourMax).toFixed(3)};--k:${k}"><i></i><span>${h.hour % 3 === 0 ? hr(h.hour) : ''}</span></div>`)}
          </div>
        </div>

        <div class="db-card c4" style="--d:10">
          <div class="db-card-head"><h3>Recent orders</h3><a class="link" href="#/orders">See all</a></div>
          <div class="feed">
            ${recent.orders.length ? recent.orders.map((o, k) => html`
              <div class="feed-row ${o.status}" style="--k:${k}">
                <div><div class="strong">${orderNo(o.id)}</div><div class="feed-meta"><small>${fmtDate(o.created_at)} · ${o.cashier ?? ''}</small></div></div>
                <div><b>${omr(o.total)}</b><div class="feed-meta" style="justify-content:flex-end"><span class="pill pay-${o.payment_method}">${o.payment_method}</span>${o.status === 'refunded' ? html`<span class="pill st-refunded">refunded</span>` : ''}</div></div>
              </div>`) : html`<p class="muted">No orders yet.</p>`}
          </div>
        </div>

        <div class="db-card c3" style="--d:11">
          <div class="db-card-head"><h3>${icon('alert', 18)} Running low</h3><a class="link" href="#/products">Stock</a></div>
          ${s.low_stock.length ? s.low_stock.slice(0, 5).map((p) => html`
            <div class="stock-row">
              <span class="best-emo" aria-hidden="true">${p.emoji}</span>
              <div><div class="strong">${p.name}</div><div class="meter"><i style="width:${Math.min((p.stock / Math.max(p.low_stock * 2, 1)) * 100, 100)}%;background:${p.stock === 0 ? C.red : C.orange}"></i></div></div>
              <span class="pill ${p.stock === 0 ? 'st-out' : 'st-low'}">${p.stock === 0 ? 'Out' : p.stock + ' left'}</span>
            </div>`) : html`<p class="muted">Everything is well stocked.</p>`}
        </div>
      </div>`);

    drawChart();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      body.querySelectorAll('.rings .arc').forEach((a) => { a.style.strokeDashoffset = a.dataset.off; });
    }));
  }

  function drawChart() {
    const el = body.querySelector('#chart');
    if (!el || !s) return;
    const W = el.clientWidth || 700, H = el.clientHeight || 290;
    const pad = { l: 44, r: 14, t: 14, b: 26 };
    const d = s.daily;
    const maxO = Math.max(...d.map((x) => x.revenue), 1) / 1000;
    const step = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500].find((m) => maxO / m <= 4) || 1000;
    const top = Math.max(Math.ceil(maxO / step), 1) * step * 1000;
    const x = (i) => pad.l + (d.length > 1 ? (i / (d.length - 1)) * (W - pad.l - pad.r) : (W - pad.l - pad.r) / 2);
    const y = (v) => pad.t + (1 - v / top) * (H - pad.t - pad.b);
    const base = H - pad.b;
    const revPts = d.map((p, i) => [x(i), y(p.revenue)]);
    const rev = smooth(revPts, pad.t, base);
    const prof = profit ? smooth(d.map((p, i) => [x(i), y(Math.max(p.profit, 0))]), pad.t, base) : '';
    const ticks = [];
    for (let v = 0; v <= top + 1; v += step * 1000) ticks.push(v);
    const every = Math.ceil(d.length / 8);
    const last = revPts[revPts.length - 1];

    el.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
        <defs>
          <linearGradient id="g-rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.blue}" stop-opacity=".24"/><stop offset="1" stop-color="${C.blue}" stop-opacity="0"/></linearGradient>
          <linearGradient id="g-prof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.green}" stop-opacity=".16"/><stop offset="1" stop-color="${C.green}" stop-opacity="0"/></linearGradient>
        </defs>
        ${ticks.map((v) => `<line class="grid-l" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end">${(v / 1000).toLocaleString('en-US')}</text>`).join('')}
        ${d.map((p, i) => ((d.length - 1 - i) % every === 0) ? `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === d.length - 1 ? 'end' : 'middle'}">${i === d.length - 1 ? 'Today' : esc(fmtDay(p.date))}</text>` : '').join('')}
        <g class="reveal">
          <path class="area" d="${rev} L${x(d.length - 1)},${base} L${x(0)},${base} Z" fill="url(#g-rev)"/>
          ${profit ? `<path class="area" d="${prof} L${x(d.length - 1)},${base} L${x(0)},${base} Z" fill="url(#g-prof)"/>` : ''}
          ${profit ? `<path class="line" d="${prof}" stroke="${C.green}"/>` : ''}
          <path class="line" d="${rev}" stroke="${C.blue}"/>
          <circle cx="${last[0]}" cy="${last[1]}" r="4.5" fill="#fff" stroke="${C.blue}" stroke-width="2.5"/>
        </g>
      </svg>
      <div class="cursor"></div><div class="knob"></div><div class="tip"></div>`;

    const cursor = el.querySelector('.cursor'), knob = el.querySelector('.knob'), tip = el.querySelector('.tip');
    el.onpointermove = (ev) => {
      const r = el.getBoundingClientRect();
      let i = Math.round(((ev.clientX - r.left - pad.l) / (W - pad.l - pad.r)) * (d.length - 1));
      i = Math.max(0, Math.min(d.length - 1, i));
      const p = d[i];
      el.classList.add('hovering');
      cursor.style.left = `${x(i)}px`; cursor.style.top = `${pad.t}px`;
      knob.style.left = `${x(i)}px`; knob.style.top = `${y(p.revenue)}px`;
      tip.innerHTML = `<span>${esc(fmtDay(p.date))}</span><b>${esc(omr(p.revenue))}</b><span>${p.orders} orders${profit ? ` · profit ${money(p.profit)}` : ''}</span>`;
      const tw = tip.offsetWidth;
      tip.style.left = `${Math.min(Math.max(x(i) - tw / 2, 0), W - tw)}px`;
      tip.style.top = `${Math.max(y(p.revenue) - 78, -10)}px`;
    };
    el.onpointerleave = () => el.classList.remove('hovering');
  }

  const onResize = debounce(drawChart, 120);
  window.addEventListener('resize', onResize);

  view.querySelectorAll('[data-days]').forEach((b) => b.addEventListener('click', () => { days = Number(b.dataset.days); load(); }));
  await load();
  return () => window.removeEventListener('resize', onResize);
}
