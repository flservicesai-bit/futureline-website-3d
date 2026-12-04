import { api, html, mount, can, omr, num, fmtDate, T, badge, shipmentTone, thumb, pageHeader, stat, card, empty } from '../lib.js';

export async function render(view) {
  const d = await api('/dashboard');
  const maxCountry = Math.max(1, ...(d.salesByCountry || []).map(([, v]) => v));

  const tiles = [
    stat({ tone: 'sea', label: 'Gear in stock', value: num(d.gearUnits), sub: 'tents, coolers, furniture…' }),
    stat({ label: 'Accessories in stock', value: num(d.accessoryUnits) }),
  ];
  if (d.stockValue != null) tiles.push(stat({ label: 'Stock value (at cost)', value: omr(d.stockValue), sub: 'landed cost × units on hand' }));
  if (d.monthRevenue != null) {
    tiles.push(stat({
      label: 'Sales this month', value: omr(d.monthRevenue),
      sub: d.monthProfit != null ? html`Profit: <b class="pos">${omr(d.monthProfit)}</b>` : `${d.monthSalesCount} sale${d.monthSalesCount === 1 ? '' : 's'}`,
    }));
  }
  if (tiles.length < 4) tiles.push(stat({ label: 'Incoming', value: num(d.incomingUnits), sub: 'units on open shipments' }));

  const actions = [];
  if (can('sales.write')) actions.push(html`<a class="btn primary" href="#/sales/new">+ New sale</a>`);
  if (can('shipments.write')) actions.push(html`<a class="btn ${actions.length ? 'secondary' : 'primary'}" href="#/shipments/new">+ New shipment</a>`);

  const low = card({
    title: html`<span class="dot-title"><i class="dot orange"></i>Low stock — reorder soon</span>`,
    bodyCls: '',
    body: d.lowStock.length ? html`<ul class="rows">${d.lowStock.slice(0, 8).map((p) => html`
      <li>
        ${thumb(p, 'sm')}
        <div class="grow">
          <a class="link block" href="#/products/${p.id}">${p.name}</a>
          <p class="meta">${p.sku} · Reorder at ${p.reorderLevel}${p.incoming > 0 ? ` · Incoming: ${p.incoming}` : ''}</p>
        </div>
        ${badge(p.onHand <= 0 ? 'red' : 'orange', `${p.onHand} units`)}
      </li>`)}</ul>` : empty('All products are above their reorder level.'),
  });

  const cards = [low];
  if (d.openShipments) {
    cards.push(card({
      title: 'Incoming from the factory', action: html`<a class="link small" href="#/shipments">View all</a>`, bodyCls: '',
      body: d.openShipments.length ? html`<ul class="rows">${d.openShipments.map((s) => html`
        <li>
          <div class="grow">
            <a class="link" href="#/shipments/${s.id}">${s.ref}</a>
            <p class="meta">${s.supplier} · ${num(s.units)} units · ${omr(s.landedOmr)}</p>
          </div>
          <div class="end">${badge(shipmentTone[s.status], T.shipmentStatus[s.status])}<p class="meta">ETA ${fmtDate(s.eta)}</p></div>
        </li>`)}</ul>` : empty('No open shipments.'),
    }));
  }
  if (d.recentSales) {
    cards.push(card({
      title: 'Recent sales', action: html`<a class="link small" href="#/sales">View all</a>`, bodyCls: '',
      body: d.recentSales.length ? html`<ul class="rows">${d.recentSales.map((s) => html`
        <li>
          <div class="grow">
            <a class="link" href="#/sales/${s.id}">${s.ref}</a>
            <p class="meta">${s.customerName || 'Walk-in customer'} · ${T.countries[s.country]} · ${fmtDate(s.date)}</p>
          </div>
          <span class="tabular strong">${omr(s.total)}</span>
        </li>`)}</ul>` : empty('No sales yet.'),
    }));
    cards.push(card({
      title: 'Sales by country (this year)',
      body: d.salesByCountry.length ? html`<ul class="bars">${d.salesByCountry.map(([c, v]) => html`
        <li>
          <div class="bar-label"><span>${T.countries[c] || c}</span><span class="tabular">${omr(v)}</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${((v / maxCountry) * 100).toFixed(1)}%"></div></div>
        </li>`)}</ul>` : empty('No sales yet.'),
    }));
  }

  mount(view, html`
    ${pageHeader({ title: 'Dashboard', subtitle: 'Today’s picture of your stock and sales', actions: actions.length ? actions : null })}
    <div class="stats">${tiles}</div>
    <div class="grid-2">${cards}</div>`);
}
