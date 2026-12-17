// Sablah Studio: a business dashboard demo, styled after FutureLine Mission Control.
// Everything runs in the browser. Sample data is generated around today's date so it
// always looks current; changes are kept in localStorage until "Reset demo".

const KEY = 'sablah-dashboard-demo-v1';
const app = document.getElementById('app');
const modal = document.getElementById('modal');
const toastEl = document.getElementById('toast');

/* ---------- helpers ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const omr = (n) => `${fmt(Math.round(n))} OMR`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function todayMuscat() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return p; // YYYY-MM-DD
}
const toDate = (ymd) => new Date(`${ymd}T00:00:00Z`);
const ymd = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toDate(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
const monthKey = (s) => s.slice(0, 7);
const shiftMonth = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return ymd(d).slice(0, 7); };
const monthLabel = (key, long) => { const [y, m] = key.split('-').map(Number); return long ? `${new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })} ${y}` : MON[m - 1]; };
const dayLabel = (s) => { const d = toDate(s); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const lastDay = (key) => { const [y, m] = key.split('-').map(Number); return ymd(new Date(Date.UTC(y, m, 0))); };
let uid = 1000;
const nextId = () => `x${uid++}`;

function rng(seed) { // mulberry32: the same sample data on every visit
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const ICON = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  finance: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  clients: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  projects: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  sprint: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
};
const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

/* ---------- sample data ---------- */
const CLIENTS = [
  { id: 'c1', name: 'Al Noor Dental Clinic', sector: 'Healthcare', plan: 'Website + bookings', monthly: 180, status: 'active', renewIn: 12, build: 100, since: 11 },
  { id: 'c2', name: 'Qurum Fitness Club', sector: 'Fitness', plan: 'Member app + CRM', monthly: 320, status: 'active', renewIn: 45, build: 100, since: 11 },
  { id: 'c3', name: 'Bahja Perfumes', sector: 'Retail', plan: 'Online store', monthly: 260, status: 'active', renewIn: 21, build: 100, since: 9 },
  { id: 'c4', name: 'Wadi Bani Tours', sector: 'Tourism', plan: 'Booking system', monthly: 210, status: 'trial', renewIn: 9, build: 70, since: 2 },
  { id: 'c5', name: 'Saffron House', sector: 'Restaurant', plan: 'POS + menu site', monthly: 150, status: 'active', renewIn: 118, build: 100, since: 7 },
  { id: 'c6', name: 'Ruwi Auto Parts', sector: 'Trading', plan: 'Inventory system', monthly: 240, status: 'active', renewIn: 80, build: 45, since: 3 },
  { id: 'c7', name: 'Masirah Logistics', sector: 'Logistics', plan: 'Fleet dashboard', monthly: 0, status: 'paused', renewIn: null, build: 30, since: 5 },
  { id: 'c8', name: 'Nizwa Heritage Hotel', sector: 'Hospitality', plan: 'Website + care plan', monthly: 120, status: 'active', renewIn: 200, build: 100, since: 6 },
];
const PROJECTS = [
  { id: 'p1', name: 'Inventory system', client: 'c6', status: 'progress', pct: 45, budget: 4800, spent: 2100, dueIn: 40 },
  { id: 'p2', name: 'Tour booking system', client: 'c4', status: 'progress', pct: 70, budget: 3200, spent: 2050, dueIn: 12 },
  { id: 'p3', name: 'Online booking upgrade', client: 'c1', status: 'progress', pct: 85, budget: 1200, spent: 980, dueIn: 5 },
  { id: 'p4', name: 'Member app v2', client: 'c2', status: 'planned', pct: 0, budget: 5500, spent: 0, dueIn: 95 },
  { id: 'p5', name: 'Ramadan campaign site', client: 'c3', status: 'live', pct: 100, budget: 1800, spent: 1650, dueIn: -20 },
  { id: 'p6', name: 'Fleet tracking dashboard', client: 'c7', status: 'hold', pct: 30, budget: 6000, spent: 1900, dueIn: -10 },
];
const RECURRING_COSTS = [
  { desc: 'Team salaries', category: 'Salaries', amount: 2900, day: 25 },
  { desc: 'Office rent, Al Khuwair', category: 'Rent', amount: 420, day: 1 },
  { desc: 'Software and hosting', category: 'Software', amount: 210, day: 3 },
  { desc: 'Marketing retainer', category: 'Marketing', amount: 350, day: 5 },
  { desc: 'Accountant', category: 'Services', amount: 120, day: 10 },
  { desc: 'Internet and phones', category: 'Utilities', amount: 85, day: 8 },
];
const ONE_OFF_COSTS = [
  ['Instagram ads campaign', 'Marketing', 180, 420], ['Freelance illustrator', 'Contractors', 250, 600],
  ['Laptop for designer', 'Equipment', 380, 520], ['Client workshop venue', 'Other', 90, 160],
  ['Stock photos licence', 'Software', 40, 90], ['Team training course', 'Other', 120, 240],
];
const PROJECT_PAYMENTS = ['Deposit', 'Milestone payment', 'Final payment', 'Design phase', 'Extra pages'];
const STARTING_CASH = 14200;

function seed() {
  const today = todayMuscat();
  const cur = monthKey(today);
  const r = rng(20261218);
  const txns = [];
  for (let back = 11; back >= 0; back--) {
    const mk = shiftMonth(cur, -back);
    const end = back === 0 ? today : lastDay(mk);
    const on = (day) => { const d = `${mk}-${String(Math.min(day, 28)).padStart(2, '0')}`; return d <= end ? d : null; };
    for (const c of CLIENTS) {
      if (!c.monthly || back > c.since || (c.status === 'paused' && back < 2)) continue;
      const d = on(1 + Math.floor(r() * 5));
      if (d) txns.push({ id: nextId(), date: d, kind: 'rev', desc: `Monthly plan, ${c.name}`, category: 'Retainer', client: c.id, amount: c.monthly });
    }
    const pays = 2 + Math.floor(r() * 3);
    for (let i = 0; i < pays; i++) {
      const c = CLIENTS[Math.floor(r() * CLIENTS.length)];
      const d = on(3 + Math.floor(r() * 25));
      if (d) txns.push({ id: nextId(), date: d, kind: 'rev', desc: `${PROJECT_PAYMENTS[Math.floor(r() * PROJECT_PAYMENTS.length)]}, ${c.name}`, category: 'Project', client: c.id, amount: Math.round(500 + r() * 1700) });
    }
    for (const e of RECURRING_COSTS) {
      const d = on(e.day);
      if (d) txns.push({ id: nextId(), date: d, kind: 'exp', desc: e.desc, category: e.category, amount: e.amount });
    }
    const extras = 1 + Math.floor(r() * 2);
    for (let i = 0; i < extras; i++) {
      const [desc, category, lo, hi] = ONE_OFF_COSTS[Math.floor(r() * ONE_OFF_COSTS.length)];
      const d = on(4 + Math.floor(r() * 24));
      if (d) txns.push({ id: nextId(), date: d, kind: 'exp', desc, category, amount: Math.round(lo + r() * (hi - lo)) });
    }
  }
  const start = addDays(today, -4);
  const tasks = [
    ['Stock count screen', 'p1', 'done', -2], ['Barcode scanning', 'p1', 'prog', 3], ['Supplier import from Excel', 'p1', 'todo', 8],
    ['Tour calendar and seats', 'p2', 'done', -3], ['Online payment step', 'p2', 'prog', -1], ['Arabic booking emails', 'p2', 'todo', 6],
    ['Booking reminders by SMS', 'p3', 'prog', 1], ['Clinic opening hours page', 'p3', 'done', -1], ['Member app wireframes', 'p4', 'todo', 9],
  ].map(([title, project, col, dueIn]) => ({ id: nextId(), title, project, col, due: addDays(today, dueIn) }));
  return { v: 1, seededOn: today, txns, tasks, sprint: { n: 14, start, end: addDays(start, 13) } };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1 && daysBetween(s.seededOn, todayMuscat()) < 7) return s;
  } catch { /* fall through to fresh data */ }
  return seed();
}
let db = load();
uid = Math.max(uid, ...[...db.txns, ...db.tasks].map((x) => Number(String(x.id).slice(1)) || 0)) + 1;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* private mode: keep in memory */ } };
save();

/* ---------- derived numbers ---------- */
const TODAY = todayMuscat();
const CUR = monthKey(TODAY);
const MONTHS = Array.from({ length: 12 }, (_, i) => shiftMonth(CUR, i - 11));
const clientById = (id) => CLIENTS.find((c) => c.id === id);
const sum = (list) => list.reduce((a, t) => a + t.amount, 0);
const inMonth = (mk) => db.txns.filter((t) => monthKey(t.date) === mk);
const revOf = (mk) => sum(inMonth(mk).filter((t) => t.kind === 'rev'));
const expOf = (mk) => sum(inMonth(mk).filter((t) => t.kind === 'exp'));
const cashAt = (mk) => STARTING_CASH + sum(db.txns.filter((t) => monthKey(t.date) <= mk && t.kind === 'rev')) - sum(db.txns.filter((t) => monthKey(t.date) <= mk && t.kind === 'exp'));
const burn = () => sum(RECURRING_COSTS);
const mrr = () => CLIENTS.filter((c) => c.status !== 'paused').reduce((a, c) => a + c.monthly, 0);
const overdueTasks = () => db.tasks.filter((t) => t.col !== 'done' && t.due < TODAY);
const renewalsSoon = () => CLIENTS.filter((c) => c.renewIn != null && c.status !== 'paused' && c.renewIn <= 30);

// Reporting month defaults to the last full month, so totals aren't half a month.
const DEFAULT_MONTH = shiftMonth(CUR, -1);
const ui = { view: 'overview', month: DEFAULT_MONTH, finFilter: 'all', finQuery: '', clientFilter: 'all', projFilter: 'all' };

/* ---------- shell ---------- */
const NAV = [
  ['overview', 'Overview'], ['finance', 'Finance'], ['clients', 'Clients'], ['projects', 'Projects'], ['sprint', 'Plan & Sprint'],
];
function badge(id) {
  if (id === 'sprint') { const n = overdueTasks().length; return n ? `<span class="nav-badge">${n}</span>` : ''; }
  if (id === 'overview') { const n = attention().filter((a) => a.tone !== 'pos').length; return n ? `<span class="nav-badge">${n}</span>` : ''; }
  return '';
}
function shell(inner) {
  return `<div class="shell">
  <aside class="side">
    <div class="side-brand">
      <div class="brand-row">
        <svg class="orbit-mark" viewBox="0 0 24 24" aria-hidden="true"><circle class="om-ring" cx="12" cy="12" r="9" pathLength="1"/><circle class="om-core" cx="12" cy="12" r="3.6"/><circle class="om-sat" cx="20" cy="7.5" r="1.8"/></svg>
        <h1>Sablah <span class="lt">Studio</span></h1>
      </div>
      <div class="dash-name"><span class="dash-bar"></span>Ops &amp; Finance</div>
    </div>
    <nav class="side-nav" aria-label="Sections">
      ${NAV.map(([id, label]) => `<button type="button" data-nav="${id}" class="${ui.view === id ? 'active' : ''}" ${ui.view === id ? 'aria-current="page"' : ''}>${ic(id)}<span>${label}</span>${badge(id)}</button>`).join('')}
    </nav>
    <div class="side-foot">
      <div class="save-line"><span class="save-dot" style="background:var(--green)"></span><span id="saveState">Saved in this browser</span></div>
      <div class="side-user">${ic('user')}Huda, Owner</div>
      <div class="side-actions">
        <button type="button" class="switch" id="theme" aria-label="Switch light or dark theme">
          <span class="sw-icon sw-sun">${ic('sun')}</span><span class="sw-icon sw-moon">${ic('moon')}</span><span class="sw-knob"></span>
        </button>
      </div>
    </div>
  </aside>
  <main class="main"><div class="tabpane active">${inner}</div><p class="foot-note">Sample data for a made-up agency in Muscat. Amounts in Omani rials (OMR).</p></main>
</div>`;
}

function monthPicker() {
  return `<label class="mini">Reporting month <select id="month">${MONTHS.slice().reverse().map((m) => `<option value="${m}" ${m === ui.month ? 'selected' : ''}>${monthLabel(m, true)}</option>`).join('')}</select></label>`;
}
const head = (title, hint, tools = '') => `<div class="page-head"><div><h2>${title}</h2><div class="page-hint">${hint}</div></div><div class="page-tools">${tools}</div></div>`;

function spark(values, cls) {
  const max = Math.max(...values), min = Math.min(...values), span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 64},${18 - ((v - min) / span) * 16 - 1}`).join(' ');
  return `<svg class="spk ${cls}" viewBox="0 0 64 18" preserveAspectRatio="none" aria-hidden="true"><polyline class="anim" pathLength="1" points="${pts}"/></svg>`;
}
const delta = (now, prev, goodUp = true) => {
  if (!prev) return '';
  const pct = Math.round(((now - prev) / prev) * 100);
  const good = goodUp ? pct >= 0 : pct <= 0;
  return `<span class="kpi-delta ${good ? 'pos' : 'neg'}">${pct >= 0 ? '+' : ''}${pct}%</span>`;
};

/* ---------- overview ---------- */
function attention() {
  const cover = Math.round((mrr() / burn()) * 100);
  const soon = renewalsSoon();
  const late = overdueTasks();
  const hold = PROJECTS.filter((p) => p.status === 'hold');
  return [
    { t: 'Client renewals', d: soon.length ? soon.map((c) => c.name).slice(0, 2).join(', ') + (soon.length > 2 ? ` +${soon.length - 2}` : '') : 'due within 30 days', v: soon.length ? `${soon.length} due` : 'none', tone: soon.length ? 'warn' : 'pos', go: 'clients' },
    { t: 'Sprint tasks', d: `${db.tasks.filter((t) => t.col === 'done').length}/${db.tasks.length} tasks done`, v: late.length ? `${late.length} overdue` : 'on track', tone: late.length ? 'neg' : 'pos', go: 'sprint' },
    { t: 'Recurring coverage', d: 'monthly plans vs fixed monthly costs', v: `${cover}%`, tone: cover >= 60 ? 'pos' : 'warn', go: 'clients' },
    { t: 'Projects on hold', d: hold.map((p) => clientById(p.client).name).join(', ') || 'none paused', v: String(hold.length), tone: hold.length ? 'neg' : 'pos', go: 'projects' },
    { t: 'Projects in progress', d: 'active build work', v: String(PROJECTS.filter((p) => p.status === 'progress').length), tone: 'warn', go: 'projects' },
  ];
}

function heroChart() {
  const hist = MONTHS.filter((m) => m <= ui.month);
  const cash = hist.map(cashAt);
  const b = burn();
  const proj = [];
  let c = cash[cash.length - 1];
  for (let i = 1; i <= 6 && c > 0; i++) { c -= b; proj.push(Math.max(c, 0)); }
  const all = [...cash, ...proj];
  const n = all.length, max = Math.max(...all) * 1.08, W = 460, H = 118;
  const x = (i) => (i / (n - 1)) * W, y = (v) => H - (v / max) * (H - 8);
  const line = cash.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const area = `0,${H} ${line} ${x(cash.length - 1)},${H}`;
  const projPts = [`${x(cash.length - 1)},${y(cash[cash.length - 1])}`, ...proj.map((v, i) => `${x(cash.length + i)},${y(v)}`)].join(' ');
  const zeroAt = proj.findIndex((v) => v <= 0);
  const runwayMonth = shiftMonth(ui.month, zeroAt >= 0 ? zeroAt + 1 : proj.length);
  const labels = all.map((_, i) => shiftMonth(hist[0], i));
  const crossPct = zeroAt >= 0 ? (x(cash.length + zeroAt) / W) * 100 : 0;
  return {
    html: `<div class="hero-chart" id="heroChart">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="hrg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="hr-stop1"/><stop offset="1" class="hr-stop2"/></linearGradient></defs>
        <line class="hr-zero" x1="0" x2="${W}" y1="${H}" y2="${H}"/>
        <polygon class="hr-area anim" points="${area}" fill="url(#hrg)"/>
        <polyline class="hr-proj" points="${projPts}"/>
        <polyline class="hr-line anim" pathLength="1" points="${line}"/>
        <g class="hr-hair" id="hair" style="display:none"><line y1="0" y2="${H}" x1="0" x2="0"/></g>
      </svg>
      ${zeroAt >= 0 ? `<div class="hr-crosslab" style="${crossPct > 82 ? 'right:0;left:auto;transform:none' : `left:${crossPct}%`}">Runway to ${monthLabel(runwayMonth)} ${runwayMonth.slice(0, 4)}</div>` : ''}
      <div class="hr-tip" id="tip" hidden></div>
      <div class="hr-months">${labels.map((m, i) => `<span>${i % 2 === (n - 1) % 2 ? monthLabel(m) : ''}</span>`).join('')}</div>
    </div>`,
    data: { all, labels, histLen: cash.length, W },
  };
}

function overview() {
  const m = ui.month, prev = shiftMonth(m, -1);
  const cash = cashAt(m), b = burn(), runway = cash / b;
  const health = runway >= 6 ? ['h-good', 'Healthy'] : runway >= 3 ? ['h-warn', 'Watch'] : ['h-bad', 'Critical'];
  const rev = revOf(m), exp = expOf(m), net = rev - exp;
  const last6 = MONTHS.filter((k) => k <= m).slice(-6);
  const chart = heroChart();
  const flowMax = Math.max(rev, exp, Math.abs(net), 1);
  const inFlight = PROJECTS.filter((p) => p.status === 'progress');
  ui.chart = chart.data;
  return `${head('Overview', 'Operations &amp; Finance · OMR', monthPicker())}
  <section class="card hero first">
    <div>
      <div class="hero-label">Net cash · end of ${monthLabel(m, true)}</div>
      <div class="hero-value">${omr(cash)}</div>
      <div class="hero-sub">runway <b>${fmt(runway, 1)} months</b> at <b>${omr(b)}/mo</b> burn <span class="chip-health ${health[0]}"><i></i>${health[1]}</span></div>
    </div>
    <div class="hero-side"><div class="hero-side-lab">Net cash · last 12 months &amp; projection</div>${chart.html}</div>
  </section>
  <section class="card kpi-strip">
    <div class="kpi"><div class="kpi-top"><span class="label">Revenue</span>${delta(rev, revOf(prev))}</div><div class="kpi-bot"><div><div class="value pos">${omr(rev)}</div><div class="meta">${inMonth(m).filter((t) => t.kind === 'rev').length} payments in ${monthLabel(m)}</div></div>${spark(last6.map(revOf), 'spk-pos')}</div></div>
    <div class="kpi"><div class="kpi-top"><span class="label">Expenses</span>${delta(exp, expOf(prev), false)}</div><div class="kpi-bot"><div><div class="value neg">${omr(exp)}</div><div class="meta">${inMonth(m).filter((t) => t.kind === 'exp').length} items recorded</div></div>${spark(last6.map(expOf), 'spk-neg')}</div></div>
    <div class="kpi"><div class="kpi-top"><span class="label">Recurring revenue</span></div><div class="kpi-bot"><div><div class="value" style="color:var(--teal2)">${omr(mrr())}/mo</div><div class="meta">covers ${Math.round((mrr() / b) * 100)}% of fixed costs</div></div>${spark(last6.map((k) => sum(inMonth(k).filter((t) => t.category === 'Retainer'))), 'spk-teal')}</div></div>
    <div class="kpi"><div class="kpi-top"><span class="label">Monthly burn</span></div><div class="kpi-bot"><div><div class="value warn">${omr(b)}/mo</div><div class="meta">${RECURRING_COSTS.length} fixed costs</div></div>${spark(last6.map(() => b), 'spk-warn')}</div></div>
  </section>
  <section class="grid2">
    <div class="card">
      <div class="sec-head"><h3>Money flow</h3><span class="hint">${monthLabel(m, true)}</span></div>
      ${[['Revenue', rev, 'linear-gradient(90deg,#0e9f7f,#2bcabb)'], ['Expenses', exp, 'linear-gradient(90deg,#e0442e,#f08a2e)'], ['Net', net, net >= 0 ? 'var(--brand)' : 'linear-gradient(90deg,#b52f22,#e0442e)']].map(([l, v, bg]) => `
        <div class="bar-row"><span class="lab">${l}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max((Math.abs(v) / flowMax) * 100, 12)}%;background:${bg}">${v < 0 ? '−' : ''}${fmt(Math.abs(v))}</div></div></div>`).join('')}
      <p class="note">Net = ${omr(net)} after ${omr(exp)} of costs this month.</p>
      <div class="sec-head" style="margin-top:22px"><h3>Projects in flight</h3><span class="hint">${inFlight.length} active</span></div>
      <div class="flight-list">${inFlight.map((p) => `<button type="button" class="flight-row" data-nav="projects"><span class="fl-name">${esc(p.name)}</span><span class="fl-client">${esc(clientById(p.client).name)}</span><div class="prog fl-prog"><div style="width:${p.pct}%;background:var(--brand)"></div></div><span class="fl-pct">${p.pct}%</span></button>`).join('')}</div>
    </div>
    <div class="card att-card">
      <div class="sec-head"><h3>Needs attention</h3><span class="hint">live status · tap to open</span></div>
      <div class="att-list">${attention().map((a) => `<button type="button" class="att-row" data-nav="${a.go}"><span class="att-txt"><div class="att-t">${a.t}</div><div class="att-d">${esc(a.d)}</div></span><span class="att-val ${a.tone}">${a.v}</span><span class="att-chev">${ic('chev')}</span></button>`).join('')}</div>
    </div>
  </section>`;
}

function wireChart() {
  const el = document.getElementById('heroChart'); if (!el || !ui.chart) return;
  const { all, labels, histLen } = ui.chart;
  const tip = document.getElementById('tip'), hair = document.getElementById('hair');
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    const i = Math.max(0, Math.min(all.length - 1, Math.round(((e.clientX - r.left) / r.width) * (all.length - 1))));
    const px = (i / (all.length - 1)) * 460;
    hair.style.display = ''; hair.querySelector('line').setAttribute('x1', px); hair.querySelector('line').setAttribute('x2', px);
    tip.hidden = false;
    tip.innerHTML = `${monthLabel(labels[i])} ${labels[i].slice(0, 4)} <b>${omr(all[i])}</b>${i >= histLen ? ' projected' : ''}`;
    tip.style.left = `${Math.min(Math.max((i / (all.length - 1)) * r.width - tip.offsetWidth / 2, 0), r.width - tip.offsetWidth)}px`;
  });
  el.addEventListener('pointerleave', () => { tip.hidden = true; hair.style.display = 'none'; });
}

/* ---------- finance ---------- */
const CAT_COLORS = ['#1fb5a8', '#4573ab', '#f5b34a', '#e0442e', '#9b6bd6', '#2fd3a8', '#f08a2e', '#96abc5'];
function donut(entries, total, label) {
  const R = 56, C = 2 * Math.PI * R;
  let off = 0;
  const arcs = entries.map(([, v], i) => { const len = (v / total) * C; const s = `<circle cx="75" cy="75" r="${R}" stroke="${CAT_COLORS[i % CAT_COLORS.length]}" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 75 75)"/>`; off += len; return s; }).join('');
  return `<svg class="donut-svg" viewBox="0 0 150 150" aria-hidden="true"><circle cx="75" cy="75" r="${R}" stroke="var(--line)"/>${arcs}<text x="75" y="76" text-anchor="middle" class="donut-mid">${fmt(total)}</text><text x="75" y="92" text-anchor="middle" class="donut-sub">${label}</text></svg>`;
}
function finance() {
  const m = ui.month;
  const list = inMonth(m)
    .filter((t) => ui.finFilter === 'all' || t.kind === ui.finFilter)
    .filter((t) => !ui.finQuery || `${t.desc} ${t.category}`.toLowerCase().includes(ui.finQuery.toLowerCase()))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const rev = revOf(m), exp = expOf(m);
  const byCat = {};
  inMonth(m).filter((t) => t.kind === 'exp').forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + t.amount; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const byClient = {};
  inMonth(m).filter((t) => t.kind === 'rev' && t.client).forEach((t) => { byClient[t.client] = (byClient[t.client] || 0) + t.amount; });
  const top = Object.entries(byClient).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topMax = top.length ? top[0][1] : 1;
  return `${head('Finance', 'Revenue and expenses, by month', `${monthPicker()}<button type="button" class="btn primary sm" id="addTxn">+ Add entry</button>`)}
  <section class="card kpi-strip first">
    <div class="kpi"><span class="label">Revenue</span><div class="value pos">${omr(rev)}</div><div class="meta">${monthLabel(m, true)}</div></div>
    <div class="kpi"><span class="label">Expenses</span><div class="value neg">${omr(exp)}</div><div class="meta">${monthLabel(m, true)}</div></div>
    <div class="kpi"><span class="label">Net</span><div class="value ${rev - exp >= 0 ? 'pos' : 'neg'}">${omr(rev - exp)}</div><div class="meta">margin ${rev ? Math.round(((rev - exp) / rev) * 100) : 0}%</div></div>
    <div class="kpi"><span class="label">Cash at month end</span><div class="value">${omr(cashAt(m))}</div><div class="meta">all accounts</div></div>
  </section>
  <section class="grid2 even">
    <div class="card"><div class="sec-head"><h3>Where the money went</h3><span class="hint">expenses by category</span></div>
      ${cats.length ? `<div class="donut-wrap">${donut(cats, exp, 'OMR spent')}<div class="legend">${cats.map(([c, v], i) => `<div><span class="dot" style="background:${CAT_COLORS[i % CAT_COLORS.length]}"></span>${esc(c)}<span class="amt">${fmt(v)}</span></div>`).join('')}</div></div>` : '<div class="empty">No expenses this month yet.</div>'}
    </div>
    <div class="card"><div class="sec-head"><h3>Top paying clients</h3><span class="hint">${monthLabel(m, true)}</span></div>
      ${top.length ? top.map(([id, v]) => `<div class="bar-row"><span class="lab" style="width:150px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(clientById(id).name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max((v / topMax) * 100, 18)}%;background:var(--brand)">${fmt(v)}</div></div></div>`).join('') : '<div class="empty">No client payments this month yet.</div>'}
    </div>
  </section>
  <section>
    <div class="controls">
      <label class="search"><span class="search-ic">${ic('search')}</span><input id="finQ" type="search" placeholder="Search entries" value="${esc(ui.finQuery)}" aria-label="Search entries"></label>
      <div class="chiprow">${[['all', 'All'], ['rev', 'Revenue'], ['exp', 'Expenses']].map(([k, l]) => `<button type="button" class="chip ${ui.finFilter === k ? 'active' : ''}" data-fin="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="table-wrap"><table>
      <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th style="text-align:right">Amount</th><th></th></tr></thead>
      <tbody>${list.length ? list.map((t) => `<tr><td class="rec-dt">${dayLabel(t.date)}</td><td>${esc(t.desc)}</td><td>${esc(t.category)}</td><td><span class="tag ${t.kind}">${t.kind === 'rev' ? 'Revenue' : 'Expense'}</span></td><td class="amt ${t.kind === 'rev' ? 'pos' : 'neg'}">${t.kind === 'rev' ? '+' : '−'}${fmt(t.amount)}</td><td class="row-actions"><button type="button" class="ibtn" data-del="${t.id}" aria-label="Delete ${esc(t.desc)}">${ic('trash')}</button></td></tr>`).join('') : '<tr><td colspan="6" class="empty">No entries match.</td></tr>'}</tbody>
    </table></div>
    <div class="tfoot"><span>Showing <b>${list.length}</b></span><span>Revenue <b>${fmt(sum(list.filter((t) => t.kind === 'rev')))}</b></span><span>Expenses <b>${fmt(sum(list.filter((t) => t.kind === 'exp')))}</b></span></div>
  </section>`;
}

function openTxnModal() {
  const cats = ['Project', 'Retainer', ...new Set([...RECURRING_COSTS, ...ONE_OFF_COSTS.map(([, c]) => ({ category: c }))].map((e) => e.category))];
  modal.innerHTML = `<form class="modal-card" id="txnForm">
    <div class="modal-head"><h3>Add entry</h3><button type="button" class="modal-x" data-close aria-label="Close">✕</button></div>
    <div class="modal-body"><div class="grid-form">
      <label class="field">Type<select name="kind"><option value="rev">Revenue</option><option value="exp">Expense</option></select></label>
      <label class="field">Amount (OMR)<input name="amount" type="number" min="1" step="0.001" required></label>
      <label class="field field-wide">Description<input name="desc" maxlength="80" required placeholder="e.g. Deposit, Qurum Fitness Club"></label>
      <label class="field">Category<select name="category">${[...new Set(cats)].map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
      <label class="field">Date<input name="date" type="date" required value="${monthKey(TODAY) === ui.month ? TODAY : lastDay(ui.month)}" min="${MONTHS[0]}-01" max="${TODAY}"></label>
    </div></div>
    <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Save entry</button></div>
  </form>`;
  showModal();
  modal.querySelector('#txnForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const amount = Math.round(Number(f.get('amount')) * 1000) / 1000;
    if (!(amount > 0)) return;
    db.txns.push({ id: nextId(), date: String(f.get('date')), kind: String(f.get('kind')), desc: String(f.get('desc')).trim(), category: String(f.get('category')), amount });
    ui.month = monthKey(String(f.get('date')));
    save(); closeModal(); render(); toast('Entry saved');
  });
}

/* ---------- clients ---------- */
function clients() {
  const list = CLIENTS.filter((c) => ui.clientFilter === 'all' || c.status === ui.clientFilter);
  const active = CLIENTS.filter((c) => c.status !== 'paused');
  return `${head('Clients', 'Plans, renewals and build progress')}
  <section class="card kpi-strip first">
    <div class="kpi"><span class="label">Active clients</span><div class="value">${active.length}</div><div class="meta">${CLIENTS.length - active.length} paused</div></div>
    <div class="kpi"><span class="label">Monthly plans</span><div class="value" style="color:var(--teal2)">${omr(mrr())}</div><div class="meta">recurring each month</div></div>
    <div class="kpi"><span class="label">Renewing in 30 days</span><div class="value warn">${renewalsSoon().length}</div><div class="meta">${omr(renewalsSoon().reduce((a, c) => a + c.monthly * 12, 0))} a year at stake</div></div>
    <div class="kpi"><span class="label">Average plan</span><div class="value">${omr(mrr() / active.length)}</div><div class="meta">per client per month</div></div>
  </section>
  <section>
    <div class="controls"><div class="chiprow">${[['all', 'All'], ['active', 'Active'], ['trial', 'Trial'], ['paused', 'Paused']].map(([k, l]) => `<button type="button" class="chip ${ui.clientFilter === k ? 'active' : ''}" data-cf="${k}">${l}</button>`).join('')}</div></div>
    <div class="table-wrap"><table>
      <thead><tr><th>Client</th><th>Sector</th><th>Plan</th><th>Status</th><th>Renews</th><th>Build</th><th style="text-align:right">Monthly</th></tr></thead>
      <tbody>${list.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.sector)}</td><td>${esc(c.plan)}</td><td><span class="tag st-${c.status}">${c.status[0].toUpperCase() + c.status.slice(1)}</span></td>
        <td class="rec-dt">${c.renewIn == null ? '—' : `${dayLabel(addDays(TODAY, c.renewIn))}${c.renewIn <= 30 ? ` <span class="warn">· ${c.renewIn}d</span>` : ''}`}</td>
        <td><div class="cl-build"><div class="prog"><div style="width:${c.build}%;background:${c.build === 100 ? 'var(--green)' : 'var(--brand)'}"></div></div><span class="cl-pct">${c.build}%</span></div></td>
        <td class="amt">${c.monthly ? fmt(c.monthly) : '—'}</td></tr>`).join('')}</tbody>
    </table></div>
  </section>`;
}

/* ---------- projects ---------- */
const PST = { planned: 'Planned', progress: 'In progress', live: 'Live', hold: 'On hold' };
function projects() {
  const list = PROJECTS.filter((p) => ui.projFilter === 'all' || p.status === ui.projFilter);
  return `${head('Projects', 'Build work, budgets and deadlines')}
  <div class="controls first"><div class="chiprow">${[['all', 'All'], ...Object.entries(PST)].map(([k, l]) => `<button type="button" class="chip ${ui.projFilter === k ? 'active' : ''}" data-pf="${k}">${l} ${k === 'all' ? '' : `· ${PROJECTS.filter((p) => p.status === k).length}`}</button>`).join('')}</div></div>
  <div class="proj-grid">${list.map((p) => {
    const due = addDays(TODAY, p.dueIn);
    const late = p.dueIn < 0 && p.status !== 'live';
    return `<article class="proj-card leftbar st-${p.status}">
      <div class="proj-tags"><span class="tag pst-${p.status}">${PST[p.status]}</span><span class="tag proj">${esc(clientById(p.client).sector)}</span></div>
      <div class="proj-name">${esc(p.name)}</div>
      <div class="proj-sub">${esc(clientById(p.client).name)}</div>
      <div class="proj-meta"><span>${p.status === 'live' ? `Launched ${dayLabel(due)}` : `Due ${dayLabel(due)}`}</span><span class="${late ? 'neg' : ''}">${p.status === 'live' ? 'done' : late ? `${-p.dueIn}d late` : `in ${p.dueIn}d`}</span></div>
      <div class="prog"><div style="width:${p.pct}%;background:${p.status === 'hold' ? 'var(--red)' : p.status === 'live' ? 'var(--green)' : 'var(--brand)'}"></div></div>
      <div class="proj-fin"><span>Budget ${fmt(p.budget)}</span><span class="neg">Spent ${fmt(p.spent)}</span><span class="proj-net pos">Left ${fmt(p.budget - p.spent)}</span></div>
    </article>`;
  }).join('') || '<div class="empty">No projects with this status.</div>'}</div>`;
}

/* ---------- sprint ---------- */
const COLS = [['todo', 'To do', 'b-todo'], ['prog', 'In progress', 'b-prog'], ['done', 'Done', 'b-done']];
function sprint() {
  const s = db.sprint, done = db.tasks.filter((t) => t.col === 'done').length;
  const projName = (id) => PROJECTS.find((p) => p.id === id)?.name ?? '';
  return `${head('Plan &amp; Sprint', `Sprint ${s.n} · ${dayLabel(s.start)} to ${dayLabel(s.end)}`, '<button type="button" class="btn primary sm" id="addTask">+ Add task</button>')}
  <section class="card sprint-head first"><span class="sprint-name">Sprint ${s.n}</span><span class="hint">${done} of ${db.tasks.length} done · ${Math.max(daysBetween(TODAY, s.end), 0)} days left</span><div class="prog"><div style="width:${db.tasks.length ? (done / db.tasks.length) * 100 : 0}%;background:var(--brand)"></div></div></section>
  <section class="board">${COLS.map(([k, label, cls]) => {
    const items = db.tasks.filter((t) => t.col === k);
    return `<div class="col"><h3>${label} <span class="count">${items.length}</span></h3>
      ${items.map((t) => {
        const late = k !== 'done' && t.due < TODAY;
        const next = k === 'todo' ? ['prog', 'Start', 'arrow'] : k === 'prog' ? ['done', 'Mark done', 'arrow'] : ['prog', 'Reopen', 'undo'];
        return `<div class="task leftbar ${cls} ${late ? 'overdue' : ''}">
          <div class="t-actions"><button type="button" class="ibtn" data-tdel="${t.id}" aria-label="Delete task">${ic('trash')}</button></div>
          <div class="t-title">${esc(t.title)}</div>
          <div class="t-meta">${esc(projName(t.project))} · <b>${late ? `${daysBetween(t.due, TODAY)}d overdue` : `due ${dayLabel(t.due)}`}</b></div>
          <button type="button" class="move-btn" data-move="${t.id}" data-to="${next[0]}">${next[1]} ${ic(next[2])}</button>
        </div>`;
      }).join('') || '<div class="empty">Nothing here.</div>'}
    </div>`;
  }).join('')}</section>`;
}
function openTaskModal() {
  modal.innerHTML = `<form class="modal-card" id="taskForm">
    <div class="modal-head"><h3>Add task</h3><button type="button" class="modal-x" data-close aria-label="Close">✕</button></div>
    <div class="modal-body"><div class="grid-form">
      <label class="field field-wide">Task<input name="title" maxlength="70" required placeholder="e.g. Arabic invoice template"></label>
      <label class="field">Project<select name="project">${PROJECTS.filter((p) => p.status !== 'live').map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
      <label class="field">Due<input name="due" type="date" required value="${addDays(TODAY, 5)}" min="${db.sprint.start}"></label>
    </div></div>
    <div class="modal-foot"><span class="spacer"></span><button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary">Add task</button></div>
  </form>`;
  showModal();
  modal.querySelector('#taskForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    db.tasks.push({ id: nextId(), title: String(f.get('title')).trim(), project: String(f.get('project')), col: 'todo', due: String(f.get('due')) });
    save(); closeModal(); render(); toast('Task added');
  });
}

/* ---------- modal, toast, theme ---------- */
let lastFocus = null;
function showModal() { lastFocus = document.activeElement; modal.hidden = false; modal.querySelector('input,select')?.focus(); }
function closeModal() { modal.hidden = true; modal.innerHTML = ''; lastFocus?.focus?.(); }
modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });
let toastT;
function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 2200); }

const THEME_KEY = 'sablah-dashboard-theme';
function applyTheme(t) { document.documentElement.dataset.theme = t; document.querySelector('meta[name="theme-color"]').content = t === 'dark' ? '#060d1a' : '#e9eef6'; }
applyTheme(localStorage.getItem(THEME_KEY) || 'light');

/* ---------- render + events ---------- */
const VIEWS = { overview, finance, clients, projects, sprint };
function render() {
  app.innerHTML = shell(VIEWS[ui.view]());
  if (ui.view === 'overview') wireChart();
}
function go(view) {
  if (!VIEWS[view]) view = 'overview';
  ui.view = view;
  if (location.hash.slice(1) !== view) history.replaceState(null, '', `#${view}`);
  render();
  window.scrollTo({ top: 0 });
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.nav) return go(b.dataset.nav);
  if (b.id === 'theme') { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; applyTheme(t); localStorage.setItem(THEME_KEY, t); return; }
  if (b.id === 'addTxn') return openTxnModal();
  if (b.id === 'addTask') return openTaskModal();
  if (b.dataset.fin) { ui.finFilter = b.dataset.fin; return render(); }
  if (b.dataset.cf) { ui.clientFilter = b.dataset.cf; return render(); }
  if (b.dataset.pf) { ui.projFilter = b.dataset.pf; return render(); }
  if (b.dataset.del) { db.txns = db.txns.filter((t) => t.id !== b.dataset.del); save(); render(); return toast('Entry deleted'); }
  if (b.dataset.tdel) { db.tasks = db.tasks.filter((t) => t.id !== b.dataset.tdel); save(); render(); return toast('Task deleted'); }
  if (b.dataset.move) { const t = db.tasks.find((x) => x.id === b.dataset.move); if (t) { t.col = b.dataset.to; save(); render(); } }
});
app.addEventListener('change', (e) => { if (e.target.id === 'month') { ui.month = e.target.value; render(); } });
app.addEventListener('input', (e) => {
  if (e.target.id !== 'finQ') return;
  ui.finQuery = e.target.value;
  const pos = e.target.selectionStart;
  render();
  const q = document.getElementById('finQ'); q.focus(); q.setSelectionRange(pos, pos);
});
document.getElementById('demo-reset').addEventListener('click', () => {
  if (!confirm('Reset the demo? Entries and tasks you added will be removed.')) return;
  localStorage.removeItem(KEY); db = seed(); save();
  Object.assign(ui, { month: DEFAULT_MONTH, finFilter: 'all', finQuery: '', clientFilter: 'all', projFilter: 'all' });
  go('overview'); toast('Demo reset');
});
window.addEventListener('hashchange', () => go(location.hash.slice(1)));
go(location.hash.slice(1) || 'overview');
