import { api, html, mount, state, can, icon, hooks, toast, openModal, resetDemoData, refreshFromStorage, ROLE_LABEL } from './lib.js';
import { renderLogin } from './views/login.js';

const app = document.getElementById('app');

// Same order and permission keys as the product's sidebar (components/layout/sidebar.tsx).
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', perm: 'dashboard.view', view: () => import('./views/dashboard.js') },
  { id: 'pos', label: 'POS', icon: 'pos', perm: 'pos.access', view: () => import('./views/pos.js') },
  { id: 'orders', label: 'Orders', icon: 'orders', perm: 'orders.view', view: () => import('./views/orders.js') },
  { id: 'kitchen', label: 'Kitchen Display', icon: 'kitchen', perm: 'kitchen.access', view: () => import('./views/kitchen.js') },
  { id: 'menu', label: 'Menu', icon: 'menu', perm: 'menu.view', view: () => import('./views/menu.js') },
  { id: 'tables', label: 'Tables', icon: 'tables', perm: 'tables.view', view: () => import('./views/tables.js') },
  { id: 'cash-register', label: 'Cash Register', icon: 'register', perm: 'cash_register.access', view: () => import('./views/register.js') },
  { id: 'reports', label: 'Reports', icon: 'reports', perm: 'reports.view', view: () => import('./views/reports.js') },
];
const HOME = { owner: 'dashboard', cashier: 'pos', waiter: 'pos', kitchen_staff: 'kitchen' };

let cleanup = null;
let current = null; // { id, mod, view }
let routeToken = 0;

const allowed = () => NAV.filter((n) => can(n.perm));
const defaultRoute = () => (allowed().find((n) => n.id === HOME[state.user.role]) || allowed()[0]).id;

function showShell() {
  const collapsed = localStorage.getItem('rpos-sidebar-collapsed') === 'true';
  const u = state.user;
  mount(app, html`
    <div class="shell ${collapsed ? 'collapsed' : ''}" id="shell">
      <div class="scrim" id="scrim"></div>
      <aside class="sidebar" aria-label="Main navigation">
        <div class="sb-top">
          <span class="sb-title">${state.config.appName}</span>
          <button class="sb-toggle" id="sb-toggle" type="button" title="Collapse sidebar" aria-label="Collapse sidebar">${icon(collapsed ? 'expand' : 'collapse', 18)}</button>
        </div>
        <nav class="sb-nav">
          ${allowed().map((n) => html`
            <a class="sb-item" href="#/${n.id}" data-nav="${n.id}" title="${n.label}">${icon(n.icon, 20)}<span>${n.label}</span></a>`)}
        </nav>
        <div class="sb-foot">
          <div class="sb-user">
            <p class="sb-name">${u.name}</p>
            <p class="sb-role">${ROLE_LABEL[u.role]}</p>
            <p class="sb-branch">${icon('building', 10)} ${state.config.branch}</p>
          </div>
          <button class="sb-item sb-logout" id="logout" type="button" title="Logout — switch role">${icon('logout', 18)}<span>Logout</span></button>
        </div>
      </aside>
      <div class="main-col">
        <header class="topbar">
          <div class="tb-left">
            <button class="icon-btn burger" id="burger" type="button" aria-label="Open menu">${icon('burger', 22)}</button>
            <span class="branch-chip">${icon('building', 14)}<span>${state.config.restaurant}</span></span>
          </div>
          <div class="tb-right">
            <span class="tb-user">${icon('wifi', 14, 'ok')} ${u.name}</span>
          </div>
        </header>
        <main id="view" tabindex="-1"></main>
      </div>
    </div>`);
  const shell = document.getElementById('shell');
  document.getElementById('logout').addEventListener('click', logout);
  document.getElementById('burger').addEventListener('click', () => shell.classList.add('nav-open'));
  document.getElementById('scrim').addEventListener('click', () => shell.classList.remove('nav-open'));
  shell.querySelectorAll('[data-nav]').forEach((a) => a.addEventListener('click', () => shell.classList.remove('nav-open')));
  document.getElementById('sb-toggle').addEventListener('click', () => {
    const c = !shell.classList.contains('collapsed');
    shell.classList.toggle('collapsed', c);
    localStorage.setItem('rpos-sidebar-collapsed', String(c));
    mount(document.getElementById('sb-toggle'), icon(c ? 'expand' : 'collapse', 18));
  });
}

async function route() {
  const view = document.getElementById('view');
  if (!view) return;
  const id = (location.hash.match(/^#\/([\w-]+)/) || [])[1];
  const entry = NAV.find((n) => n.id === id);
  if (!entry || !can(entry.perm)) {
    if (entry) toast('Your role does not have access to that page', 'error');
    location.replace('#/' + defaultRoute());
    return;
  }
  const token = ++routeToken;
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === id));
  cleanup?.(); cleanup = null; current = null;
  view.className = '';
  mount(view, html`<div class="spinner-wrap"><div class="spinner"></div></div>`);
  try {
    const mod = await entry.view();
    if (token !== routeToken) return;
    // A fresh host per page, so listeners a view adds die with it.
    const host = document.createElement('div');
    host.className = 'page view-' + id + ' enter';
    view.replaceChildren(host);
    cleanup = (await mod.render(host)) || null;
    current = { id, mod, view: host };
    view.scrollTop = 0;
  } catch (e) {
    if (token !== routeToken) return;
    mount(view, html`<div class="empty-box"><p>Couldn’t load this page: ${e.message}</p></div>`);
  }
}

async function logout() {
  try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ }
  boot(false);
}

hooks.onUnauthorized = () => {
  if (state.user) { state.user = null; toast('Your session ended. Please sign in again.', 'error'); boot(false); }
};

async function boot(resume = true) {
  cleanup?.(); cleanup = null; current = null; routeToken++;
  document.querySelectorAll('.backdrop').forEach((b) => b.remove());
  state.user = null;
  if (resume) { try { Object.assign(state, await api('/me')); } catch { state.user = null; } }
  if (!state.user) {
    renderLogin(app, (session) => { Object.assign(state, session); location.hash = ''; boot(true); });
    return;
  }
  showShell();
  if (!location.hash || location.hash === '#') location.replace('#/' + defaultRoute());
  route();
}

/* Another tab changed the data (e.g. the kitchen screen open in a second window): refresh live views. */
window.addEventListener('storage', (e) => {
  if (e.key !== 'restaurant-pos-demo:v1') return;
  refreshFromStorage();
  if (!state.user) return;
  if (!e.newValue) { boot(false); return; }
  if (current?.mod.live && !document.querySelector('.backdrop')) current.mod.live();
});

/* ---- demo banner: reset this browser's data ---- */
function confirmReset() {
  if (document.querySelector('.backdrop')) return;
  const m = openModal(html`
    <div class="modal-head"><h3>Reset demo data?</h3><button type="button" class="icon-btn" data-close aria-label="Close">${icon('x', 18)}</button></div>
    <p class="muted">This wipes every order, menu, table and register change made in this browser and restores the original demo restaurant. You will be signed out.</p>
    <div class="modal-actions"><button type="button" class="btn btn-outline" data-close autofocus>Cancel</button><button type="button" class="btn btn-danger" id="do-reset">Reset demo</button></div>`,
  { size: 'sm', label: 'Reset demo data' });
  m.el.querySelector('#do-reset').addEventListener('click', () => {
    resetDemoData();
    m.close();
    location.hash = '';
    boot(false);
    toast('Demo data reset', 'success');
  });
}
document.getElementById('demo-reset')?.addEventListener('click', confirmReset);

window.addEventListener('hashchange', () => state.user && route());
boot();
