import { api, html, mount, state, can, canAny, icon, hooks, toast, openModal, resetDemoData } from './lib.js';
import { renderLogin } from './views/login.js';

const app = document.getElementById('app');

const NAV = [
  { id: 'reports',  label: 'Dashboard', icon: 'dashboard',  allow: () => can('reports.read'),                      view: () => import('./views/reports.js') },
  { id: 'pos',      label: 'Sell',      icon: 'sell',     allow: () => can('pos.sell'),                          view: () => import('./views/pos.js') },
  { id: 'orders',   label: 'Orders',    icon: 'orders',   allow: () => canAny('orders.read', 'orders.read.own'), view: () => import('./views/orders.js') },
  { id: 'products', label: 'Inventory', icon: 'products', allow: () => can('products.read'),                     view: () => import('./views/products.js') },
  { id: 'users',    label: 'Team',      icon: 'users',    allow: () => can('users.manage'),                      view: () => import('./views/users.js') },
];

const ROLE_LABEL = { owner: 'Owner', cashier: 'Cashier', viewer: 'Viewer' };
let cleanup = null;
let routeToken = 0;

function defaultRoute() {
  return (NAV.find((n) => n.allow() && (state.user.role === 'cashier' ? n.id === 'pos' : n.id === 'reports')) || NAV.find((n) => n.allow())).id;
}

function showShell() {
  const items = NAV.filter((n) => n.allow());
  mount(app, html`
    <div class="shell">
      <nav class="rail" aria-label="Main">
        <div class="rail-brand">
          <div class="rail-logo" aria-hidden="true">L</div>
          <div><b>${state.config.store_name.split(' ')[0]}</b><small>${state.config.store_name.replace(/^\S+\s*/, '') || 'Point of sale'}</small></div>
        </div>
        <div class="rail-label">Menu</div>
        <div class="rail-items">
          ${items.map((n) => html`
            <a class="rail-item" href="#/${n.id}" data-nav="${n.id}">
              ${icon(n.icon, 20)}<span>${n.label}</span>
            </a>`)}
        </div>
        <div class="rail-user">
          <div class="who" title="${state.user.name}">
            <span class="avatar">${state.user.name.split(' ').map((p) => p[0]).slice(0, 2).join('')}</span>
            <span class="who-text"><span class="who-name">${state.user.name}</span><span class="role role-${state.user.role}">${ROLE_LABEL[state.user.role]}</span></span>
          </div>
          <button class="rail-item" id="logout" aria-label="Sign out and switch role" title="Sign out and switch role">${icon('logout', 20)}<span>Sign out</span></button>
        </div>
      </nav>
      <main id="view" tabindex="-1"></main>
    </div>`);
  document.getElementById('logout').addEventListener('click', logout);
}

async function route() {
  const view = document.getElementById('view');
  if (!view) return;
  const id = (location.hash.match(/^#\/(\w+)/) || [])[1];
  const entry = NAV.find((n) => n.id === id);
  if (!entry || !entry.allow()) {
    if (id && !entry) { /* unknown */ }
    else if (entry) toast('Your role does not have access to that page', 'error');
    location.replace('#/' + defaultRoute());
    return;
  }
  const token = ++routeToken;
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === id));
  cleanup?.();
  cleanup = null;
  view.className = 'view-enter';
  mount(view, html`<div class="loading">Loading…</div>`);
  try {
    const mod = await entry.view();
    if (token !== routeToken) return;
    view.innerHTML = '';
    cleanup = (await mod.render(view)) || null;
  } catch (e) {
    if (token !== routeToken) return;
    mount(view, html`<div class="empty"><h2>Couldn’t load this page</h2><p>${e.message}</p></div>`);
  }
}

async function logout() {
  try { await api('/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
  boot(false);
}

hooks.onUnauthorized = () => {
  if (state.user) {
    state.user = null;
    toast('Your session ended. Please sign in again.', 'error');
    boot(false);
  }
};

async function boot(tryResume = true) {
  cleanup?.(); cleanup = null; routeToken++;
  document.querySelectorAll('.backdrop').forEach((b) => b.remove());
  if (tryResume) {
    try { Object.assign(state, await api('/me')); } catch { state.user = null; }
  } else state.user = null;

  if (!state.user) {
    renderLogin(app, async (session) => {
      Object.assign(state, session);
      location.hash = '';
      boot(true);
    });
    return;
  }
  showShell();
  if (!location.hash || location.hash === '#') location.replace('#/' + defaultRoute());
  route();
}

/* ---- demo banner: reset this browser's data ---- */
function confirmReset() {
  if (document.querySelector('.backdrop')) return;
  const m = openModal(html`
    <div class="stack">
      <header class="modal-head"><h2>Reset demo data?</h2><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
      <p>This wipes every sale, item, stock and team change made in this browser and restores the original demo data. You will be signed out.</p>
      <div class="modal-actions"><button type="button" class="btn" data-close autofocus>Cancel</button><button type="button" class="btn danger" id="do-reset">Reset demo</button></div>
    </div>`, { label: 'Reset demo data' });
  m.el.querySelector('#do-reset').addEventListener('click', () => {
    resetDemoData();
    m.close();
    location.hash = '';
    boot(false);
    toast('Demo data reset', 'ok');
  });
}
document.getElementById('demo-reset')?.addEventListener('click', confirmReset);

window.addEventListener('hashchange', () => state.user && route());
boot();
