import { html, mount, icon, toast, openModal, nowParts } from './lib.js';
import * as store from './store.js';
import { renderLogin } from './views/login.js';

const app = document.getElementById('app');

/* Routes mirror the real app's pages. `need` is the section toggle that guards the page
 * ('owner' = owner only, null = any signed-in person), checked here and again in the store. */
const ROUTES = [
  [/^$/, null, () => import('./views/dashboard.js'), 'dashboard'],
  [/^alerts$/, null, () => import('./views/dashboard.js'), 'alertsPage'],
  [/^rentals$/, 'rentals', () => import('./views/rentals.js'), 'list'],
  [/^rentals\/new$/, 'rentals', () => import('./views/rentals.js'), 'newRental'],
  [/^rentals\/(\d+)$/, 'rentals', () => import('./views/rentals.js'), 'detail'],
  [/^rentals\/(\d+)\/close$/, 'rentals', () => import('./views/rentals.js'), 'close'],
  [/^rentals\/(\d+)\/edit$/, 'rentals', () => import('./views/rentals.js'), 'edit'],
  [/^rentals\/(\d+)\/contract$/, 'rentals', () => import('./views/rentals.js'), 'contract'],
  [/^rentals\/(\d+)\/receipt\/(\d+)$/, 'rentals', () => import('./views/rentals.js'), 'receipt'],
  [/^calendar$/, 'rentals', () => import('./views/calendar.js'), 'calendar'],
  [/^cars$/, 'cars', () => import('./views/cars.js'), 'list'],
  [/^cars\/new$/, 'cars', () => import('./views/cars.js'), 'form'],
  [/^cars\/(\d+)$/, 'cars', () => import('./views/cars.js'), 'detail'],
  [/^cars\/(\d+)\/edit$/, 'cars', () => import('./views/cars.js'), 'form'],
  [/^customers$/, 'customers', () => import('./views/customers.js'), 'list'],
  [/^customers\/new$/, 'customers', () => import('./views/customers.js'), 'form'],
  [/^customers\/(\d+)$/, 'customers', () => import('./views/customers.js'), 'detail'],
  [/^customers\/(\d+)\/edit$/, 'customers', () => import('./views/customers.js'), 'form'],
  [/^money$/, 'money', () => import('./views/money.js'), 'money'],
  [/^tours$/, 'guides', () => import('./views/tours.js'), 'list'],
  [/^tours\/new$/, 'guides', () => import('./views/tours.js'), 'form'],
  [/^tours\/(\d+)$/, 'guides', () => import('./views/tours.js'), 'detail'],
  [/^tours\/(\d+)\/edit$/, 'guides', () => import('./views/tours.js'), 'form'],
  [/^guides$/, 'guides', () => import('./views/tours.js'), 'guides'],
  [/^guides\/(\d+)$/, 'guides', () => import('./views/tours.js'), 'guide'],
  [/^guides\/(\d+)\/voucher\/(\d+)$/, 'guides', () => import('./views/tours.js'), 'voucher'],
  [/^settings$/, 'owner', () => import('./views/settings.js'), 'settings'],
];

const allowed = (need) => (need === null ? true : need === 'owner' ? store.isOwner() : store.can(need));

function navItems() {
  const overdue = store.can('rentals') ? store.db().rentals.filter((r) => r.status === 'active' && store.isOverdue(r, nowParts())).length : 0;
  return [
    { href: '', label: 'Dashboard', icon: 'dashboard', badge: overdue },
    store.can('rentals') && { href: 'rentals', label: 'Rentals', icon: 'rentals' },
    store.can('rentals') && { href: 'calendar', label: 'Calendar', icon: 'calendar' },
    store.can('cars') && { href: 'cars', label: 'Cars', icon: 'cars' },
    store.can('customers') && { href: 'customers', label: 'Customers', icon: 'customers' },
    store.can('money') && { href: 'money', label: 'Money', icon: 'money' },
    store.can('guides') && { href: 'tours', label: 'Tours', icon: 'guides' },
    store.isOwner() && { href: 'settings', label: 'Settings', icon: 'settings' },
  ].filter(Boolean);
}

const emblem = (size = 18) => html`<span class="emblem">${icon('guides', size)}</span>`;
const wordmark = () => html`<span class="wordmark">${emblem()}<span><span class="wm-name">Wadi Drive</span><span class="wm-tag">CAR RENTAL</span></span></span>`;

function showShell() {
  const u = store.me();
  mount(app, html`
    <div class="topbar no-print">
      ${wordmark()}
      <div class="topbar-actions">
        <a class="bell" href="#/alerts" data-bell aria-label="Alerts">${icon('bell')}<span class="bell-count" data-bell-count hidden></span></a>
        <button type="button" class="menu-btn" id="menu-btn" aria-label="Menu" aria-expanded="false">${icon('menu', 20)}</button>
      </div>
    </div>
    <aside class="side no-print" id="side">
      <div class="side-top">${wordmark()}
        <a class="bell" href="#/alerts" data-bell aria-label="Alerts">${icon('bell')}<span class="bell-count" data-bell-count hidden></span></a>
      </div>
      <nav class="nav" id="nav" aria-label="Main"></nav>
      <div class="side-foot">
        <div class="side-user"><b>${u.name}</b><span>${u.role === 'owner' ? 'Owner' : 'Staff'}</span></div>
        <div class="side-actions"><button type="button" class="side-btn out" id="logout">Sign out</button></div>
      </div>
    </aside>
    <main id="view" tabindex="-1"></main>
    <nav class="tabs no-print" id="tabs" aria-label="Sections"></nav>`);
  document.getElementById('logout').addEventListener('click', () => { store.signOut(); boot(); });
  const side = document.getElementById('side');
  const menuBtn = document.getElementById('menu-btn');
  menuBtn.addEventListener('click', () => {
    const open = side.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  side.addEventListener('click', (e) => { if (e.target.closest('a')) { side.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); } });
}

function paintNav(path) {
  const items = navItems();
  const active = (href) => (href === '' ? path === '' : path === href || path.startsWith(href + '/') || (href === 'tours' && path.startsWith('guides')));
  const badge = (n) => (n ? html`<span class="nav-badge">${n}</span>` : '');
  mount(document.getElementById('nav'), html`${items.map((n) => html`
    <a class="nav-item ${active(n.href) ? 'active' : ''}" href="#/${n.href}" ${active(n.href) ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span>${badge(n.badge)}</a>`)}`);
  mount(document.getElementById('tabs'), html`${items.map((n) => html`
    <a class="tab ${active(n.href) ? 'active' : ''}" href="#/${n.href}">${icon(n.icon)}<span>${n.label}</span>${badge(n.badge)}</a>`)}`);
  const count = store.visibleAlerts().length;
  document.querySelectorAll('[data-bell]').forEach((b) => {
    b.classList.toggle('active', path === 'alerts');
    b.setAttribute('aria-label', count ? `Alerts (${count})` : 'Alerts');
    const c = b.querySelector('[data-bell-count]');
    c.textContent = count; c.hidden = !count;
  });
}

let routeToken = 0;
async function route() {
  if (!store.me()) return boot();
  const view = document.getElementById('view');
  if (!view) return;
  const path = (location.hash.replace(/^#\/?/, '').split('?')[0] || '').replace(/\/$/, '');
  let found = null;
  for (const [re, need, load, fn] of ROUTES) { const m = path.match(re); if (m) { found = { need, load, fn, params: m.slice(1) }; break; } }
  if (!found) { location.replace('#/'); return; }
  if (!allowed(found.need)) {
    toast('Your account does not have access to that page', 'error');
    location.replace('#/');
    return;
  }
  const token = ++routeToken;
  paintNav(path);
  try {
    const mod = await found.load();
    if (token !== routeToken) return;
    const scroll = window.scrollY;
    const samePage = view.dataset.path === path;
    view.dataset.path = path;
    view.innerHTML = '';
    mod[found.fn](view, ...found.params);
    if (!samePage) window.scrollTo(0, 0); else window.scrollTo(0, scroll);
  } catch (e) {
    console.error(e);
    mount(view, html`<div class="wrap"><div class="card empty">Couldn’t load this page: ${e.message}</div></div>`);
  }
}

function boot() {
  routeToken++;
  document.querySelectorAll('.backdrop').forEach((b) => b.remove());
  if (!store.me()) {
    renderLogin(app, (userId) => {
      store.signIn(userId);
      history.replaceState(null, '', '#/');
      showShell();
      route();
    });
    return;
  }
  showShell();
  route();
}

/* Whole-row links: a table row with data-href opens on click unless the click hit a control inside it. */
document.addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-href]');
  if (!tr || e.target.closest('a,button,input,select,textarea,label')) return;
  location.hash = '#/' + tr.dataset.href;
});

/* ---- demo banner: reset this browser's data ---- */
document.getElementById('demo-reset')?.addEventListener('click', () => {
  if (document.querySelector('.backdrop')) return;
  const m = openModal(html`
    <h2 class="modal-title">Reset demo data?</h2>
    <p class="modal-text">This wipes every rental, payment, car, customer and setting changed in this browser and restores the original demo data. You will be signed out.</p>
    <div class="modal-actions"><button type="button" class="btn btn-secondary" data-close autofocus>Cancel</button><button type="button" class="btn btn-danger" id="do-reset">Reset demo</button></div>`, { label: 'Reset demo data' });
  m.el.querySelector('#do-reset').addEventListener('click', () => {
    store.reset();
    m.close();
    history.replaceState(null, '', location.pathname);
    boot();
    toast('Demo data reset', 'ok');
  });
});

window.addEventListener('hashchange', () => (store.me() ? route() : boot()));
window.addEventListener('app:render', () => route());
window.addEventListener('storage', (e) => { if (e.key === store.STORAGE_KEY) { store.reload(); boot(); } });
boot();
