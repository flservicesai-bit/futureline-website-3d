import { api, html, mount, state, can, icon, hooks, toast, openModal, resetDemoData } from './lib.js';
import { renderLogin } from './views/login.js';

const app = document.getElementById('app');

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', allow: () => true },
  { id: 'products', label: 'Products', icon: 'products', allow: () => can('products.read') },
  { id: 'shipments', label: 'Shipments', icon: 'shipments', allow: () => can('shipments.read') },
  { id: 'sales', label: 'Sales', icon: 'sales', allow: () => can('sales.read') },
];

// [hash pattern, permission, module, export]
const ROUTES = [
  [/^dashboard$/, null, () => import('./views/dashboard.js'), 'render'],
  [/^products$/, 'products.read', () => import('./views/products.js'), 'renderList'],
  [/^products\/new$/, 'products.write', () => import('./views/products.js'), 'renderForm'],
  [/^products\/(\d+)$/, 'products.read', () => import('./views/products.js'), 'renderDetail'],
  [/^products\/(\d+)\/edit$/, 'products.write', () => import('./views/products.js'), 'renderForm'],
  [/^shipments$/, 'shipments.read', () => import('./views/shipments.js'), 'renderList'],
  [/^shipments\/new$/, 'shipments.write', () => import('./views/shipments.js'), 'renderNew'],
  [/^shipments\/(\d+)$/, 'shipments.read', () => import('./views/shipments.js'), 'renderDetail'],
  [/^sales$/, 'sales.read', () => import('./views/sales.js'), 'renderList'],
  [/^sales\/new$/, 'sales.write', () => import('./views/sales.js'), 'renderNew'],
  [/^sales\/(\d+)$/, 'sales.read', () => import('./views/sales.js'), 'renderDetail'],
];

const ROLE_LABEL = { owner: 'Owner', warehouse: 'Warehouse', sales: 'Sales' };
let routeToken = 0;

function showShell() {
  const items = NAV.filter((n) => n.allow());
  const initials = state.user.name.split(' ').map((p) => p[0]).slice(0, 2).join('');
  mount(app, html`
    <div class="shell">
      <aside class="side no-print">
        <div class="side-top">
          <a class="brand" href="#/dashboard" aria-label="${state.config.company} home">
            <span class="brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="34" height="34"><rect width="32" height="32" rx="8" fill="#5c9bc2"/><path d="M6 23 13.5 10l4.5 7.5 2.5-4L26 23H6Z" fill="#fff"/><path d="M6 23h20" stroke="#0e2a48" stroke-width="1.5"/></svg>
            </span>
            <span class="brand-text"><b>Trailhead</b><small>Outdoor Supply</small></span>
          </a>
          <span class="brand-tag">${state.config.tagline}</span>
          <button class="side-out-m" id="logout-m" type="button" aria-label="Sign out and switch role">${icon('logout', 18)}</button>
        </div>
        <nav class="side-nav" aria-label="Main">
          ${items.map((n) => html`<a class="nav-link" href="#/${n.id}" data-nav="${n.id}">${icon(n.icon)}<span>${n.label}</span></a>`)}
        </nav>
        <div class="side-foot">
          <div class="who"><span class="avatar">${initials}</span><span><b>${state.user.name}</b><span class="role role-${state.user.role}">${ROLE_LABEL[state.user.role]}</span></span></div>
          <button class="nav-link" id="logout" type="button">${icon('logout')}<span>Sign out</span></button>
        </div>
      </aside>
      <main id="view" tabindex="-1"></main>
    </div>`);
  document.getElementById('logout').addEventListener('click', logout);
  document.getElementById('logout-m').addEventListener('click', logout);
}

export async function route() {
  const view = document.getElementById('view');
  if (!view) return;
  const full = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = full.split('?');
  const hit = ROUTES.map(([re, perm, load, name]) => ({ m: re.exec(path), perm, load, name })).find((r) => r.m);
  if (!hit) { location.replace('#/dashboard'); return; }
  if (hit.perm && !can(hit.perm)) {
    toast('Your role does not have access to that page', 'error');
    location.replace('#/dashboard');
    return;
  }
  const token = ++routeToken;
  const section = path.split('/')[0];
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === section;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  view.className = 'view-enter';
  mount(view, html`<div class="loading">Loading…</div>`);
  try {
    const mod = await hit.load();
    if (token !== routeToken) return;
    view.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'wrap';
    view.append(inner);
    await mod[hit.name](inner, { id: hit.m[1] ? Number(hit.m[1]) : null, query: new URLSearchParams(qs), path });
    if (token === routeToken) { view.scrollTop = 0; window.scrollTo(0, 0); }
  } catch (e) {
    if (token !== routeToken) return;
    mount(view, html`<div class="wrap"><div class="empty big"><h2>Couldn’t load this page</h2><p>${e.message}</p><p><a class="link" href="#/dashboard">Go to the dashboard</a></p></div></div>`);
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
  routeToken++;
  document.querySelectorAll('.backdrop').forEach((b) => b.remove());
  if (tryResume) {
    try { Object.assign(state, await api('/me')); } catch { state.user = null; }
  } else state.user = null;

  if (!state.user) {
    renderLogin(app, (session) => {
      Object.assign(state, session);
      history.replaceState(null, '', '#/dashboard');
      boot(true);
    });
    return;
  }
  showShell();
  if (!location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', '#/dashboard');
  route();
}

/* ---- demo bar: reset this browser's data ---- */
function confirmReset() {
  if (document.querySelector('.backdrop')) return;
  const m = openModal(html`
    <h2 class="modal-title">Reset demo data?</h2>
    <p class="modal-body">This wipes every product, shipment, sale and stock change made in this browser and restores the original demo data. You will be signed out.</p>
    <div class="modal-actions"><button type="button" class="btn secondary" data-close autofocus>Cancel</button><button type="button" class="btn danger-solid" id="do-reset">Reset demo</button></div>`, { label: 'Reset demo data' });
  m.el.querySelector('#do-reset').addEventListener('click', () => {
    resetDemoData();
    m.close();
    history.replaceState(null, '', location.pathname + location.search);
    boot(false);
    toast('Demo data reset', 'ok');
  });
}
document.getElementById('demo-reset')?.addEventListener('click', confirmReset);

window.addEventListener('hashchange', () => state.user && route());
boot();
