/*
 * In-browser "server" for the Restaurant POS demo.
 *
 * A trimmed port of the product's API (orders, kitchen, menu, tables, cash register, reports) to a
 * plain ES module: the same order status flow, role permissions, VAT maths (5% added on top, OMR in
 * integer baisa) and table release rules, with the data kept in one localStorage key instead of a
 * database. PIN sign-in, branches, sockets and the print bridge are dropped; sign-in is one click.
 *
 *   const store = createStore();
 *   store.handle('GET', '/orders/active')   // -> { status, data } (never throws for API errors)
 *   store.reset()                          // wipe and re-seed
 */

export const STORAGE_KEY = 'restaurant-pos-demo:v1';
const VERSION = 1;

export const CONFIG = {
  appName: 'Restaurant POS',
  restaurant: 'Ember & Olive Kitchen',
  branch: 'Main Branch',
  currency: 'OMR',
  vatBp: 500,            // 5% VAT, added on top of menu prices
  tzOffsetHours: 4,      // Asia/Muscat
};

/* ---------- errors ---------- */
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (m) => new HttpError(400, m);
const forbidden = (m = 'Your role does not have permission to do that') => new HttpError(403, m);
const notFound = (m = 'Not found') => new HttpError(404, m);

/* ---------- roles & permissions (mirrors packages/shared/src/permissions.ts defaults) ---------- */
const ALL = [
  'dashboard.view', 'pos.access', 'orders.view', 'orders.cancel', 'kitchen.access',
  'tables.view', 'tables.edit', 'menu.view', 'menu.edit', 'cash_register.access', 'reports.view',
];
export const ROLE_PERMS = {
  owner: ALL,
  cashier: ['pos.access', 'orders.view', 'cash_register.access', 'tables.view'],
  waiter: ['pos.access', 'orders.view', 'tables.view'],
  kitchen_staff: ['kitchen.access', 'orders.view'],
};
export const ROLE_LABEL = { owner: 'Owner', cashier: 'Cashier', waiter: 'Waiter', kitchen_staff: 'Kitchen Staff' };
const can = (u, p) => !!u && ROLE_PERMS[u.role]?.includes(p);
const need = (u, p) => { if (!can(u, p)) throw forbidden(); };

/* ---------- order status flow (packages/shared ORDER_STATUS_FLOW) ---------- */
export const STATUS_FLOW = {
  pending: ['confirmed', 'cancelled', 'not_picked_up'],
  confirmed: ['preparing', 'cancelled', 'not_picked_up'],
  preparing: ['ready', 'cancelled', 'not_picked_up'],
  ready: ['served', 'not_picked_up'],
  served: ['completed', 'not_picked_up'],
  completed: [], cancelled: [], not_picked_up: [],
};
const FINAL = ['completed', 'cancelled', 'not_picked_up'];
const KITCHEN = ['pending', 'confirmed', 'preparing', 'ready'];

/* ---------- money & time ---------- */
export const vatOf = (subtotal) => Math.round((subtotal * CONFIG.vatBp) / 10000);
const HOUR = 3600_000, MIN = 60_000, DAY = 86400_000;
const stamp = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';
const localDay = (iso) => new Date(Date.parse(iso) + CONFIG.tzOffsetHours * HOUR).toISOString().slice(0, 10);
const todayLocal = (now) => new Date(now + CONFIG.tzOffsetHours * HOUR).toISOString().slice(0, 10);

/* ---------- seed data (all invented) ---------- */
export const DEMO_ACCOUNTS = [
  { role: 'owner', name: 'Faisal Al-Hinai' },
  { role: 'cashier', name: 'Maryam Al-Saadi' },
  { role: 'waiter', name: 'Rashid Al-Amri' },
  { role: 'kitchen_staff', name: 'Anil Kumar' },
];

const MODS = {
  side: { name: 'Side', required: true, max: 1, options: [['Fries', 0], ['Saffron rice', 0], ['Grilled vegetables', 300]] },
  cook: { name: 'Cooking', required: true, max: 1, options: [['Medium', 0], ['Medium well', 0], ['Well done', 0]] },
  extras: { name: 'Extras', required: false, max: 3, options: [['Extra cheese', 300], ['Fried egg', 250], ['Jalapeños', 200]] },
  sauce: { name: 'Sauce', required: true, max: 1, options: [['Buffalo', 0], ['Smoky BBQ', 0], ['Garlic & lemon', 0]] },
  sugar: { name: 'Sugar', required: false, max: 1, options: [['Regular', 0], ['Less sugar', 0], ['No sugar', 0]] },
  size: { name: 'Size', required: true, max: 1, options: [['Regular', 0], ['Large', 400]] },
};

// [name, emoji, price (baisa), prep minutes, popularity weight, modifier group keys, description]
const MENU = {
  Starters: [
    ['Hummus with Olive Oil', '🫘', 1200, 5, 7, [], 'Chickpea purée, tahini, warm bread'],
    ['Red Lentil Soup', '🥣', 1100, 5, 5, [], 'Slow-cooked lentils, cumin, lemon'],
    ['Fattoush Salad', '🥗', 1500, 6, 6, [], 'Crisp greens, sumac, toasted bread'],
    ['Chicken Wings', '🍗', 2400, 12, 6, ['sauce'], 'Eight wings with a dip of your choice'],
    ['Halloumi Fries', '🧀', 2200, 8, 4, [], 'Golden halloumi, pomegranate glaze'],
  ],
  Grills: [
    ['Mixed Grill Platter', '🍖', 6500, 22, 6, ['side'], 'Kofta, tawook and lamb cubes for one'],
    ['Shish Tawook', '🍢', 3800, 16, 9, ['side'], 'Marinated chicken skewers, garlic sauce'],
    ['Lamb Kofta', '🥙', 4200, 16, 5, ['side'], 'Spiced minced lamb, grilled tomato'],
    ['Grilled Hammour', '🐟', 5500, 20, 4, ['side'], 'Whole fillet, lemon butter, herbs'],
    ['Ember Beef Burger', '🍔', 3500, 14, 8, ['cook', 'extras'], 'Smash patty, cheddar, house sauce'],
  ],
  'Rice & Mains': [
    ['Chicken Mandi', '🍛', 3900, 18, 9, [], 'Slow-roasted chicken over smoked rice'],
    ['Lamb Kabsa', '🍚', 4800, 20, 6, [], 'Tender lamb shoulder, spiced rice'],
    ['Shrimp Biryani', '🦐', 4500, 18, 5, [], 'Gulf shrimp, saffron basmati, raita'],
    ['Mushroom Risotto', '🍄', 3600, 15, 3, [], 'Creamy arborio, parmesan, thyme'],
  ],
  Wraps: [
    ['Chicken Shawarma Wrap', '🌯', 1300, 7, 10, [], 'Garlic toum, pickles, fries inside'],
    ['Falafel Wrap', '🧆', 1000, 6, 5, [], 'Crispy falafel, tahini, salad'],
    ['Club Sandwich', '🥪', 2300, 8, 4, [], 'Triple-decker, turkey, egg, fries'],
  ],
  Desserts: [
    ['Kunafa', '🍮', 2000, 10, 5, [], 'Warm cheese pastry, rose syrup'],
    ['Um Ali', '🥧', 1800, 8, 4, [], 'Baked pastry pudding, nuts, cream'],
    ['Sticky Date Pudding', '🍰', 1600, 6, 4, [], 'Toffee sauce, vanilla ice cream'],
  ],
  Drinks: [
    ['Lemon & Mint', '🍋', 1200, 3, 9, ['sugar'], 'Fresh lemon, mint, crushed ice'],
    ['Mango Juice', '🥭', 1400, 3, 6, ['size'], 'Fresh mango, blended to order'],
    ['Arabic Coffee Pot', '☕', 1500, 4, 3, [], 'Cardamom coffee with dates'],
    ['Soft Drink', '🥤', 500, 1, 7, [], 'Can, chilled'],
    ['Mineral Water', '💧', 300, 1, 6, [], 'Small bottle'],
  ],
};

const TABLES = [
  ['T1', 2, 'ground'], ['T2', 2, 'ground'], ['T3', 4, 'ground'], ['T4', 4, 'ground'],
  ['T5', 4, 'ground'], ['T6', 6, 'ground'], ['T7', 6, 'ground'], ['T8', 8, 'ground'],
  ['P1', 2, 'terrace'], ['P2', 4, 'terrace'], ['P3', 4, 'terrace'], ['P4', 6, 'terrace'],
];

function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const nextId = (S, t) => ++S.seq[t];

function buildLine(S, item, qty, optionIds = [], notes = '') {
  const modifiers = [];
  for (const g of item.modifier_groups) {
    for (const o of g.options) if (optionIds.includes(o.id)) modifiers.push({ option_id: o.id, name: o.name, price: o.price });
  }
  const modifiers_total = modifiers.reduce((s, m) => s + m.price, 0);
  return {
    id: nextId(S, 'lines'), item_id: item.id, name: item.name, qty, unit_price: item.price,
    modifiers, modifiers_total, subtotal: (item.price + modifiers_total) * qty, notes, status: 'pending',
  };
}

function priceOrder(o) {
  o.subtotal = o.items.reduce((s, l) => s + l.subtotal, 0);
  o.vat = vatOf(o.subtotal);
  o.total = o.subtotal + o.vat;
  return o;
}

const orderNumber = (S) => `ORD-${String(nextId(S, 'order_no')).padStart(4, '0')}`;

export function seedState(now) {
  const S = {
    v: VERSION, clock: now,
    seq: { users: 0, categories: 0, items: 0, options: 0, tables: 0, orders: 0, order_no: 0, lines: 0, payments: 0, sessions: 0 },
    users: [], categories: [], items: [], tables: [], orders: [], sessions: [], session: null,
  };
  const uid = {};
  for (const a of DEMO_ACCOUNTS) {
    const id = nextId(S, 'users');
    S.users.push({ id, name: a.name, role: a.role });
    uid[a.role] = id;
  }

  let sort = 0;
  const weighted = [];
  for (const [cat, rows] of Object.entries(MENU)) {
    const cid = nextId(S, 'categories');
    S.categories.push({ id: cid, name: cat, sort: sort++, active: true });
    for (const [name, emoji, price, prep, weight, mods, description] of rows) {
      const groups = mods.map((k) => ({
        id: k, name: MODS[k].name, required: MODS[k].required, max: MODS[k].max,
        options: MODS[k].options.map(([n, p]) => ({ id: nextId(S, 'options'), name: n, price: p })),
      }));
      const item = { id: nextId(S, 'items'), category_id: cid, name, emoji, price, prep_min: prep, description, available: true, modifier_groups: groups, created_at: stamp(now - 40 * DAY) };
      S.items.push(item);
      weighted.push([item, weight]);
    }
  }
  for (const [number, capacity, floor] of TABLES) S.tables.push({ id: nextId(S, 'tables'), number, capacity, floor, status: 'available' });

  const rand = rng(1717);
  const pick = () => {
    const total = weighted.reduce((s, [, w]) => s + w, 0);
    let r = rand() * total;
    for (const [it, w] of weighted) { r -= w; if (r <= 0) return it; }
    return weighted[0][0];
  };
  const defaultOpts = (item) => item.modifier_groups.filter((g) => g.required).map((g) => g.options[Math.floor(rand() * g.options.length)].id);
  const tz = CONFIG.tzOffsetHours * HOUR;
  const nowLocal = new Date(now + tz);
  const cutoff = now - 45 * MIN; // keep history clear of today's live orders
  const methods = () => { const r = rand(); return r < 0.42 ? 'cash' : r < 0.9 ? 'card' : 'transfer'; };

  /* ---- 14 days of finished orders so reports and the dashboard have something to show ---- */
  for (let back = 13; back >= 0; back--) {
    const day = Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() - back);
    const dow = new Date(day).getUTCDay();
    const count = Math.round(([4, 5].includes(dow) ? 46 : 32) * (0.8 + rand() * 0.45));
    const mins = [];
    for (let i = 0; i < count; i++) {
      const lunch = rand() < 0.4;
      mins.push(lunch ? 12 * 60 + Math.floor(rand() * 180) : 18 * 60 + Math.floor(rand() * 300));
    }
    mins.sort((a, b) => a - b);
    for (const m of mins) {
      const at = day + m * MIN - tz + Math.floor(rand() * 60) * 1000;
      if (at > cutoff) continue;
      const dine = rand() < 0.6;
      const o = {
        id: nextId(S, 'orders'), number: orderNumber(S), type: dine ? 'dine_in' : 'takeaway',
        table_id: dine ? S.tables[Math.floor(rand() * S.tables.length)].id : null,
        source: dine && rand() < 0.12 ? 'qr' : 'pos', waiter_id: dine ? uid.waiter : uid.cashier,
        customer_name: '', notes: '', created_at: stamp(at), items: [], payments: [],
        status: 'completed', payment_status: 'completed', cancel_reason: '',
      };
      const n = 1 + Math.floor(rand() * (dine ? 4 : 2.6));
      for (let i = 0; i < n; i++) {
        const it = pick();
        const ln = buildLine(S, it, 1 + (rand() < 0.22 ? 1 : 0), defaultOpts(it));
        ln.status = 'ready';
        o.items.push(ln);
      }
      priceOrder(o);
      const r = rand();
      if (r < 0.025) { o.status = 'cancelled'; o.payment_status = 'pending'; o.cancel_reason = 'Customer left before ordering was finished'; }
      else if (r < 0.035 && !dine) { o.status = 'not_picked_up'; o.payment_status = 'pending'; }
      else {
        const method = methods();
        const received = method === 'cash' ? Math.ceil(o.total / 1000) * 1000 + (rand() < 0.35 ? 5000 : 0) : null;
        o.payments.push({ id: nextId(S, 'payments'), method, amount: o.total, received, change: received ? received - o.total : null, reference: '', at: stamp(at + (25 + rand() * 40) * MIN) });
      }
      o.completed_at = stamp(at + (dine ? 55 : 15) * MIN);
      S.orders.push(o);
    }
  }

  /* ---- cash register: closed sessions for previous days, one open now ---- */
  for (let back = 6; back >= 1; back--) {
    const day = Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() - back);
    const open = day + 11 * HOUR - tz, close = day + 23.6 * HOUR - tz;
    const cashIn = S.orders.filter((o) => o.payments.some((p) => p.method === 'cash' && Date.parse(p.at) >= open && Date.parse(p.at) <= close))
      .reduce((s, o) => s + o.payments.filter((p) => p.method === 'cash').reduce((a, p) => a + p.amount, 0), 0);
    const expected = 20000 + cashIn;
    const diff = rand() < 0.6 ? 0 : (rand() < 0.5 ? -1 : 1) * (Math.floor(rand() * 4) + 1) * 100;
    S.sessions.push({ id: nextId(S, 'sessions'), opened_by: uid.cashier, opened_at: stamp(open), opening: 20000, closed_by: rand() < 0.5 ? uid.owner : uid.cashier, closed_at: stamp(close), closing: expected + diff, expected, difference: diff, notes: diff < 0 ? 'Short counted, rechecked drawer' : '', status: 'closed' });
  }
  const openAt = Math.min(now - 2 * HOUR, Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate()) + 11 * HOUR - tz);
  const sid = nextId(S, 'sessions');
  S.sessions.push({ id: sid, opened_by: uid.cashier, opened_at: stamp(openAt), opening: 20000, status: 'open' });

  /* ---- today's live floor: orders at every stage so the kitchen display is busy ---- */
  const T = (n) => S.tables.find((t) => t.number === n);
  const byName = (n) => S.items.find((i) => i.name === n);
  const live = [
    { ago: 2, type: 'dine_in', table: 'T5', status: 'pending', source: 'qr', lines: [['Chicken Mandi', 2], ['Fattoush Salad', 1], ['Lemon & Mint', 2]] },
    { ago: 4, type: 'dine_in', table: 'P2', status: 'pending', source: 'qr', lines: [['Shish Tawook', 1], ['Mango Juice', 1]], notes: { 'Shish Tawook': 'No garlic sauce' } },
    { ago: 7, type: 'dine_in', table: 'T2', status: 'confirmed', lines: [['Ember Beef Burger', 1], ['Halloumi Fries', 1], ['Soft Drink', 2]] },
    { ago: 11, type: 'takeaway', status: 'preparing', paid: 'card', customer: 'Walk-in', lines: [['Chicken Shawarma Wrap', 3], ['Falafel Wrap', 1]] },
    { ago: 14, type: 'dine_in', table: 'T4', status: 'preparing', lines: [['Mixed Grill Platter', 1], ['Hummus with Olive Oil', 1], ['Red Lentil Soup', 2]], readyFirst: 2 },
    { ago: 21, type: 'dine_in', table: 'T7', status: 'ready', lines: [['Lamb Kabsa', 2], ['Shrimp Biryani', 1], ['Mineral Water', 3]] },
    { ago: 38, type: 'dine_in', table: 'T1', status: 'served', lines: [['Grilled Hammour', 1], ['Kunafa', 1], ['Arabic Coffee Pot', 1]] },
  ];
  for (const L of live) {
    const at = now - L.ago * MIN;
    const o = {
      id: nextId(S, 'orders'), number: orderNumber(S), type: L.type, table_id: L.table ? T(L.table).id : null,
      source: L.source || 'pos', waiter_id: L.type === 'dine_in' ? uid.waiter : uid.cashier,
      customer_name: L.customer || '', notes: '', created_at: stamp(at), items: [], payments: [],
      status: L.status, payment_status: 'pending', cancel_reason: '',
    };
    L.lines.forEach(([n, q], i) => {
      const it = byName(n);
      const ln = buildLine(S, it, q, it.modifier_groups.filter((g) => g.required).map((g) => g.options[0].id), L.notes?.[n] || '');
      if (['ready', 'served'].includes(L.status) || (L.readyFirst && i < L.readyFirst)) ln.status = 'ready';
      else if (L.status === 'preparing') ln.status = 'preparing';
      o.items.push(ln);
    });
    priceOrder(o);
    if (L.paid) o.payments.push({ id: nextId(S, 'payments'), method: L.paid, amount: o.total, received: null, change: null, reference: '', at: stamp(at) }), o.payment_status = 'completed';
    if (L.table) T(L.table).status = 'occupied';
    S.orders.push(o);
  }
  T('T3').status = 'reserved';
  T('T6').status = 'needs_cleaning';
  return S;
}

/* ---------- time shift: while nobody is looking, the restaurant "pauses" ---------- */
function rebase(S, now) {
  const delta = now - (S.clock || now);
  S.clock = now;
  if (delta < 20 * MIN) return false;
  const sh = (iso) => (iso ? stamp(Date.parse(iso) + delta) : iso);
  for (const o of S.orders) {
    o.created_at = sh(o.created_at); o.completed_at = sh(o.completed_at);
    for (const p of o.payments) p.at = sh(p.at);
  }
  for (const s of S.sessions) { s.opened_at = sh(s.opened_at); s.closed_at = sh(s.closed_at); }
  return true;
}

/* ---------- views of the data ---------- */
function orderView(S, o) {
  const t = o.table_id ? S.tables.find((x) => x.id === o.table_id) : null;
  const w = S.users.find((u) => u.id === o.waiter_id);
  return { ...o, table: t ? { id: t.id, number: t.number } : null, waiter: w ? { id: w.id, name: w.name } : null };
}

function summarize(orders) {
  const paid = orders.filter((o) => o.payment_status === 'completed');
  const revenue = paid.reduce((s, o) => s + o.total, 0);
  const vat = paid.reduce((s, o) => s + o.vat, 0);
  const pay = { cash: 0, card: 0, transfer: 0 };
  for (const o of paid) for (const p of o.payments) pay[p.method] = (pay[p.method] || 0) + p.amount;
  const valid = orders.filter((o) => !['cancelled', 'not_picked_up'].includes(o.status));
  return {
    revenue, vat, orders: paid.length, avg: paid.length ? Math.round(revenue / paid.length) : 0, payments: pay,
    dine_in: valid.filter((o) => o.type === 'dine_in').length, takeaway: valid.filter((o) => o.type === 'takeaway').length,
    cancelled: orders.filter((o) => o.status === 'cancelled').length,
  };
}

/* ---------- the store ---------- */
export function createStore(storage = globalThis.localStorage, clock = () => Date.now()) {
  let S = null;

  function load() {
    if (S) return S;
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (raw) { const p = JSON.parse(raw); if (p?.v === VERSION) S = p; }
    } catch { /* corrupted: reseed */ }
    if (!S) { S = seedState(clock()); save(); }
    else if (rebase(S, clock())) save();
    return S;
  }
  function save() {
    S.clock = clock();
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(S)); } catch { /* private mode: keep in memory */ }
  }
  /** Pick up changes another tab wrote (kitchen screen in one tab, till in another). */
  function refresh() {
    try {
      const raw = storage?.getItem(STORAGE_KEY);
      if (raw) { const p = JSON.parse(raw); if (p?.v === VERSION) S = p; }
    } catch { /* ignore */ }
  }

  const me = () => {
    const s = load();
    const u = s.session && s.users.find((x) => x.id === s.session);
    return u || null;
  };
  const config = () => ({ ...CONFIG });

  const routes = [];
  const on = (method, pattern, fn) => {
    const keys = [];
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, fn });
  };

  /* ---- session ---- */
  on('GET', '/demo', (S) => ({ accounts: DEMO_ACCOUNTS.map((a) => ({ ...a, label: ROLE_LABEL[a.role] })) }));
  on('POST', '/login', (S, u, b) => {
    const user = S.users.find((x) => x.role === b?.role);
    if (!user) throw bad('Unknown role');
    S.session = user.id; save();
    return { user: { ...user, perms: ROLE_PERMS[user.role] }, config: config() };
  });
  on('POST', '/logout', (S) => { S.session = null; save(); return { ok: true }; });
  on('GET', '/me', (S, u) => {
    if (!u) throw new HttpError(401, 'Not signed in');
    return { user: { ...u, perms: ROLE_PERMS[u.role] }, config: config() };
  });

  /* ---- menu ---- */
  on('GET', '/menu', (S, u) => {
    if (!can(u, 'pos.access') && !can(u, 'menu.view')) throw forbidden();
    return S.categories.slice().sort((a, b) => a.sort - b.sort).map((c) => ({ ...c, items: S.items.filter((i) => i.category_id === c.id) }));
  });
  on('POST', '/menu/categories', (S, u, b) => {
    need(u, 'menu.edit');
    const name = String(b?.name || '').trim();
    if (!name) throw bad('Category name is required');
    if (S.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw bad('A category with that name already exists');
    const c = { id: nextId(S, 'categories'), name, sort: S.categories.length, active: true };
    S.categories.push(c); save(); return c;
  });
  on('PATCH', '/menu/categories/:id', (S, u, b, p) => {
    need(u, 'menu.edit');
    const c = S.categories.find((x) => x.id === +p.id); if (!c) throw notFound();
    if (b.name != null) { const n = String(b.name).trim(); if (!n) throw bad('Category name is required'); c.name = n; }
    if (b.move) {
      const list = S.categories.slice().sort((a, z) => a.sort - z.sort);
      const i = list.indexOf(c), j = i + (b.move < 0 ? -1 : 1);
      if (list[j]) { [list[i], list[j]] = [list[j], list[i]]; list.forEach((x, k) => { x.sort = k; }); }
    }
    save(); return c;
  });
  on('DELETE', '/menu/categories/:id', (S, u, b, p) => {
    need(u, 'menu.edit');
    if (S.items.some((i) => i.category_id === +p.id)) throw bad('Move or delete the items in this category first');
    S.categories = S.categories.filter((c) => c.id !== +p.id); save(); return { ok: true };
  });
  const cleanItem = (b) => {
    const name = String(b?.name || '').trim();
    const price = Number(b?.price);
    const prep = Math.max(0, Math.round(Number(b?.prep_min) || 0));
    if (!name) throw bad('Item name is required');
    if (!Number.isInteger(price) || price <= 0 || price > 999000) throw bad('Enter a valid price');
    return { name, price, prep_min: prep, description: String(b?.description || '').trim().slice(0, 140), emoji: String(b?.emoji || '🍽️').slice(0, 4) || '🍽️' };
  };
  on('POST', '/menu/items', (S, u, b) => {
    need(u, 'menu.edit');
    const f = cleanItem(b);
    if (!S.categories.some((c) => c.id === +b.category_id)) throw bad('Pick a category');
    const it = { id: nextId(S, 'items'), category_id: +b.category_id, ...f, available: true, modifier_groups: [], created_at: stamp(clock()) };
    S.items.push(it); save(); return it;
  });
  on('PATCH', '/menu/items/:id', (S, u, b, p) => {
    need(u, 'menu.edit');
    const it = S.items.find((x) => x.id === +p.id); if (!it) throw notFound();
    if ('available' in b && Object.keys(b).length === 1) it.available = !!b.available;
    else {
      Object.assign(it, cleanItem({ ...it, ...b }));
      if (b.category_id && S.categories.some((c) => c.id === +b.category_id)) it.category_id = +b.category_id;
    }
    save(); return it;
  });
  on('DELETE', '/menu/items/:id', (S, u, b, p) => {
    need(u, 'menu.edit');
    S.items = S.items.filter((x) => x.id !== +p.id); save(); return { ok: true };
  });

  /* ---- tables ---- */
  on('GET', '/tables', (S, u) => {
    if (!can(u, 'tables.view') && !can(u, 'pos.access')) throw forbidden();
    return S.tables.map((t) => {
      const o = S.orders.find((x) => x.table_id === t.id && !FINAL.includes(x.status));
      return { ...t, order: o ? { id: o.id, number: o.number, total: o.total, status: o.status, paid: o.payment_status === 'completed' } : null };
    });
  });
  const cleanTable = (S, b, id) => {
    const number = String(b?.number || '').trim().toUpperCase();
    const capacity = Math.round(Number(b?.capacity));
    const floor = String(b?.floor || '').trim().toLowerCase();
    if (!number) throw bad('Table number is required');
    if (S.tables.some((t) => t.number === number && t.id !== id)) throw bad(`Table ${number} already exists`);
    if (!(capacity >= 1 && capacity <= 30)) throw bad('Capacity must be 1 to 30 seats');
    if (!floor) throw bad('Floor is required');
    return { number, capacity, floor };
  };
  on('POST', '/tables', (S, u, b) => {
    need(u, 'tables.edit');
    const t = { id: nextId(S, 'tables'), ...cleanTable(S, b), status: 'available' };
    S.tables.push(t); save(); return t;
  });
  on('PATCH', '/tables/:id', (S, u, b, p) => {
    const t = S.tables.find((x) => x.id === +p.id); if (!t) throw notFound();
    if (b.status) {
      if (!can(u, 'tables.view')) throw forbidden();
      if (!['available', 'occupied', 'reserved', 'needs_cleaning'].includes(b.status)) throw bad('Unknown status');
      if (b.status !== 'occupied' && S.orders.some((o) => o.table_id === t.id && !FINAL.includes(o.status))) throw bad(`Table ${t.number} has an open order`);
      t.status = b.status;
    } else { need(u, 'tables.edit'); Object.assign(t, cleanTable(S, b, t.id)); }
    save(); return t;
  });
  on('DELETE', '/tables/:id', (S, u, b, p) => {
    need(u, 'tables.edit');
    if (S.orders.some((o) => o.table_id === +p.id && !FINAL.includes(o.status))) throw bad('This table has an open order');
    S.tables = S.tables.filter((t) => t.id !== +p.id); save(); return { ok: true };
  });

  /* ---- orders ---- */
  on('GET', '/orders', (S, u, b, p, q) => {
    need(u, 'orders.view');
    let list = S.orders.slice();
    if (q.date) list = list.filter((o) => localDay(o.created_at) === q.date);
    const f = q.filter || 'all';
    if (f === 'awaiting_payment') list = list.filter((o) => o.payment_status === 'pending' && !['cancelled', 'not_picked_up'].includes(o.status));
    else if (f === 'paid') list = list.filter((o) => o.payment_status === 'completed');
    else if (f === 'not_picked_up' || f === 'cancelled') list = list.filter((o) => o.status === f);
    list.sort((a, z) => z.id - a.id);
    const page = Math.max(1, +q.page || 1), size = 20;
    return { orders: list.slice((page - 1) * size, page * size).map((o) => orderView(S, o)), total: list.length, page, pages: Math.max(1, Math.ceil(list.length / size)) };
  });
  on('GET', '/orders/active', (S, u) => {
    if (!can(u, 'kitchen.access') && !can(u, 'orders.view')) throw forbidden();
    return S.orders.filter((o) => KITCHEN.includes(o.status)).sort((a, z) => a.id - z.id).map((o) => orderView(S, o));
  });
  on('POST', '/orders', (S, u, b) => {
    need(u, 'pos.access');
    const type = b?.type === 'takeaway' ? 'takeaway' : 'dine_in';
    let table = null;
    if (type === 'dine_in') {
      table = S.tables.find((t) => t.id === +b.table_id);
      if (!table) throw bad('Select a table for dine-in orders');
      if (S.orders.some((o) => o.table_id === table.id && !FINAL.includes(o.status))) throw bad(`Table ${table.number} already has an open order`);
    }
    if (!Array.isArray(b?.items) || !b.items.length) throw bad('The cart is empty');
    const o = {
      id: nextId(S, 'orders'), number: orderNumber(S), type, table_id: table?.id ?? null, source: 'pos', waiter_id: u.id,
      customer_name: String(b.customer_name || '').trim().slice(0, 60), notes: '', created_at: stamp(clock()),
      items: [], payments: [], status: 'confirmed', payment_status: 'pending', cancel_reason: '',
    };
    for (const l of b.items) {
      const it = S.items.find((x) => x.id === +l.item_id);
      if (!it || !it.available) throw bad(`${it ? it.name : 'An item'} is not available`);
      const qty = Math.round(+l.qty);
      if (!(qty >= 1 && qty <= 99)) throw bad('Invalid quantity');
      for (const g of it.modifier_groups) {
        const chosen = g.options.filter((x) => (l.options || []).includes(x.id)).length;
        if (g.required && chosen < 1) throw bad(`Choose a ${g.name.toLowerCase()} for ${it.name}`);
        if (chosen > g.max) throw bad(`Too many ${g.name.toLowerCase()} options for ${it.name}`);
      }
      o.items.push(buildLine(S, it, qty, l.options || [], String(l.notes || '').slice(0, 80)));
    }
    priceOrder(o);
    if (b.payment) takePayment(o, b.payment);
    if (table) table.status = 'occupied';
    S.orders.push(o); save();
    return orderView(S, o);
  });

  function takePayment(o, pay) {
    if (o.payment_status === 'completed') throw bad('This order is already paid');
    const m = pay?.method;
    const at = stamp(clock());
    if (m === 'cash') {
      const rec = Math.round(+pay.received);
      if (!(rec >= o.total)) throw bad('Amount received is less than the total');
      o.payments.push({ id: nextId(S, 'payments'), method: 'cash', amount: o.total, received: rec, change: rec - o.total, reference: '', at });
    } else if (m === 'card' || m === 'transfer') {
      o.payments.push({ id: nextId(S, 'payments'), method: m, amount: o.total, received: null, change: null, reference: String(pay.reference || '').slice(0, 40), at });
    } else if (m === 'split') {
      const cash = Math.round(+pay.cash), card = Math.round(+pay.card);
      if (!(cash > 0 && card > 0) || Math.abs(cash + card - o.total) > 1) throw bad(`Split amounts must add up to the total`);
      const rec = pay.received ? Math.round(+pay.received) : cash;
      if (rec < cash) throw bad('Cash received is less than the cash amount');
      o.payments.push({ id: nextId(S, 'payments'), method: 'cash', amount: cash, received: rec, change: rec - cash, reference: '', at });
      o.payments.push({ id: nextId(S, 'payments'), method: 'card', amount: o.total - cash, received: null, change: null, reference: String(pay.reference || '').slice(0, 40), at });
    } else throw bad('Choose a payment method');
    o.payment_status = 'completed';
  }

  function finish(o, status) {
    o.status = status;
    if (FINAL.includes(status)) {
      o.completed_at = stamp(clock());
      const t = o.table_id && S.tables.find((x) => x.id === o.table_id);
      if (t && !S.orders.some((x) => x !== o && x.table_id === t.id && !FINAL.includes(x.status))) t.status = 'available';
    }
  }

  on('PATCH', '/orders/:id/status', (S, u, b, p) => {
    const o = S.orders.find((x) => x.id === +p.id); if (!o) throw notFound('Order not found');
    const to = b?.status;
    if (to === 'cancelled') { need(u, 'orders.cancel'); if (!String(b.reason || '').trim()) throw bad('Enter a cancellation reason'); }
    else if (to === 'not_picked_up') need(u, 'pos.access');
    else if (!can(u, 'kitchen.access')) throw forbidden('Only the kitchen moves orders through preparation');
    if (!(STATUS_FLOW[o.status] || []).includes(to)) throw bad(`Cannot move an order from ${o.status.replace(/_/g, ' ')} to ${String(to).replace(/_/g, ' ')}`);
    if (to === 'cancelled') o.cancel_reason = String(b.reason).trim().slice(0, 120);
    if (to === 'preparing') o.items.forEach((l) => { if (l.status === 'pending') l.status = 'preparing'; });
    if (to === 'ready') o.items.forEach((l) => { l.status = 'ready'; });
    // A paid order that reaches the table is done; an unpaid one waits for Close Bill.
    finish(o, to === 'served' && o.payment_status === 'completed' ? 'completed' : to);
    save(); return orderView(S, o);
  });
  on('PATCH', '/orders/:id/items/:line/status', (S, u, b, p) => {
    need(u, 'kitchen.access');
    const o = S.orders.find((x) => x.id === +p.id); if (!o) throw notFound('Order not found');
    const l = o.items.find((x) => x.id === +p.line); if (!l) throw notFound();
    l.status = b?.status === 'ready' ? 'ready' : 'preparing';
    save(); return orderView(S, o);
  });
  on('POST', '/orders/:id/payment', (S, u, b, p) => {
    need(u, 'pos.access');
    const o = S.orders.find((x) => x.id === +p.id); if (!o) throw notFound('Order not found');
    if (['cancelled', 'not_picked_up'].includes(o.status)) throw bad('This order is closed');
    takePayment(o, b);
    // Closing the bill finishes the order once the food is out; mid-cook it stays on the kitchen screen.
    if (o.status === 'served') finish(o, 'completed');
    save(); return orderView(S, o);
  });

  /* ---- cash register ---- */
  const cashIn = (s, until) => S.orders.reduce((sum, o) => sum + o.payments
    .filter((p) => p.method === 'cash' && Date.parse(p.at) >= Date.parse(s.opened_at) && Date.parse(p.at) <= until)
    .reduce((a, p) => a + p.amount, 0), 0);
  const sessionView = (s) => {
    const name = (id) => S.users.find((x) => x.id === id)?.name || '—';
    return { ...s, opened_by_name: name(s.opened_by), closed_by_name: s.closed_by ? name(s.closed_by) : null, cash_in: s.status === 'open' ? cashIn(s, clock()) : undefined };
  };
  on('GET', '/register', (S, u) => {
    need(u, 'cash_register.access');
    const cur = S.sessions.find((s) => s.status === 'open');
    return { current: cur ? sessionView(cur) : null, history: S.sessions.filter((s) => s.status === 'closed').sort((a, z) => z.id - a.id).map(sessionView) };
  });
  on('POST', '/register/open', (S, u, b) => {
    need(u, 'cash_register.access');
    if (S.sessions.some((s) => s.status === 'open')) throw bad('The register is already open');
    const amt = Math.round(+b?.opening);
    if (!(amt >= 0)) throw bad('Enter the opening amount');
    S.sessions.push({ id: nextId(S, 'sessions'), opened_by: u.id, opened_at: stamp(clock()), opening: amt, status: 'open' });
    save(); return { ok: true };
  });
  on('POST', '/register/close', (S, u, b) => {
    need(u, 'cash_register.access');
    const s = S.sessions.find((x) => x.status === 'open'); if (!s) throw bad('The register is not open');
    const amt = Math.round(+b?.closing);
    if (!(amt >= 0)) throw bad('Enter the counted cash');
    const now = clock();
    s.expected = s.opening + cashIn(s, now);
    Object.assign(s, { closing: amt, difference: amt - s.expected, closed_by: u.id, closed_at: stamp(now), notes: String(b.notes || '').slice(0, 120), status: 'closed' });
    save(); return sessionView(s);
  });

  /* ---- dashboard & reports ---- */
  on('GET', '/reports/daily', (S, u, b, p, q) => {
    if (!can(u, 'dashboard.view') && !can(u, 'reports.view')) throw forbidden();
    const day = q.date || todayLocal(clock());
    const orders = S.orders.filter((o) => localDay(o.created_at) === day);
    return { date: day, ...summarize(orders), active: S.orders.filter((o) => !FINAL.includes(o.status)).length };
  });
  on('GET', '/reports/range', (S, u, b, p, q) => {
    need(u, 'reports.view');
    const { start, end } = q;
    const orders = S.orders.filter((o) => { const d = localDay(o.created_at); return d >= start && d <= end; });
    const days = [];
    for (let d = Date.parse(start + 'T00:00:00Z'); d <= Date.parse(end + 'T00:00:00Z') && days.length < 400; d += DAY) {
      const key = new Date(d).toISOString().slice(0, 10);
      const s = summarize(orders.filter((o) => localDay(o.created_at) === key));
      days.push({ date: key, revenue: s.revenue, orders: s.orders });
    }
    return { totals: summarize(orders), days };
  });
  on('GET', '/reports/top-items', (S, u, b, p, q) => {
    need(u, 'reports.view');
    const { start, end } = q;
    const map = new Map();
    for (const o of S.orders) {
      const d = localDay(o.created_at);
      if (d < start || d > end || o.payment_status !== 'completed') continue;
      for (const l of o.items) {
        const r = map.get(l.item_id) || { name: l.name, qty: 0, revenue: 0 };
        r.qty += l.qty; r.revenue += l.subtotal; map.set(l.item_id, r);
      }
    }
    return [...map.values()].sort((a, z) => z.qty - a.qty || z.revenue - a.revenue).slice(0, 10);
  });

  function handle(method, path, body) {
    const S0 = load();
    const [p, qs] = path.split('?');
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    const r = routes.find((x) => x.method === method && x.re.test(p));
    if (!r) return { status: 404, data: { error: 'Not found' } };
    const m = p.match(r.re);
    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
    try {
      const user = me();
      const open = ['/demo', '/login', '/me', '/logout'].includes(p);
      if (!open && !user) throw new HttpError(401, 'Please sign in');
      const data = r.fn(S0, user, body || {}, params, q);
      return { status: 200, data: JSON.parse(JSON.stringify(data)) };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, data: { error: e.message } };
      console.error(e);
      return { status: 500, data: { error: 'Something went wrong' } };
    }
  }

  function reset() {
    S = seedState(clock());
    save();
  }

  return { handle, reset, refresh };
}
