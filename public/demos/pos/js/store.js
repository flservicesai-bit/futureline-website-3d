/*
 * In-browser "server" for the Luban POS demo.
 *
 * A port of the original Node + SQLite API (server/*.js) to a plain ES module with no DOM access:
 * the same routes, permissions, validation and business rules, with the data kept in one versioned
 * localStorage key instead of a database. Passwords, sessions, CSRF and login throttling are dropped
 * (there is no server to protect); sign-in is one click per role.
 *
 *   const store = createStore();              // uses globalThis.localStorage
 *   store.handle('GET', '/products')          // -> { status, data } (never throws for API errors)
 *   store.request('POST', '/orders', body)    // -> data, or throws HttpError
 *   store.reset()                             // wipe and re-seed
 */

export const STORAGE_KEY = 'luban-pos-demo:v1';
const VERSION = 1;

export const CONFIG = {
  storeName: 'Luban Coffee & Bakery',
  currency: 'OMR',
  decimals: 3,            // OMR has 1000 baisa; all money is stored as integer baisa
  taxBp: 500,             // 5% Oman VAT, in basis points; prices are VAT-inclusive
  tzOffsetHours: 4,       // Asia/Muscat (no DST)
  cashierMaxDiscountPct: 10,
};

/* ---------- errors ---------- */
export class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const bad = (m, code) => new HttpError(400, m, code);
const forbidden = (m = 'You do not have permission to do that') => new HttpError(403, m, 'forbidden');
const notFound = (m = 'Not found') => new HttpError(404, m, 'not_found');
const conflict = (m, code) => new HttpError(409, m, code);

/* ---------- roles & permissions (single source of truth; the UI mirrors this via /me) ---------- */
const ALL = [
  'pos.sell',
  'orders.read', 'orders.read.own', 'orders.refund',
  'products.read', 'products.write', 'products.cost',
  'reports.read', 'reports.profit',
  'users.manage',
];
export const ROLE_PERMS = {
  owner: ALL,
  cashier: ['pos.sell', 'orders.read.own', 'products.read'],
  viewer: ['orders.read', 'products.read', 'reports.read'],
};
export const ROLES = Object.keys(ROLE_PERMS);
const ROLE_LABEL = { owner: 'Owner', cashier: 'Cashier', viewer: 'Viewer' };
export const can = (user, perm) => !!user && !!ROLE_PERMS[user.role]?.includes(perm);
export const canAny = (user, perms) => perms.some((p) => can(user, p));
export const maxDiscountPct = (user) => (user.role === 'owner' ? 100 : CONFIG.cashierMaxDiscountPct);

/* ---------- money ---------- */
/** Prices are VAT-inclusive. discountPct may have up to 2 decimals. All amounts are integer baisa. */
export function computeTotals(subtotal, discountPct = 0) {
  const discount = Math.round((subtotal * Math.round(discountPct * 100)) / 10000);
  const total = subtotal - discount;
  const tax = Math.round((total * CONFIG.taxBp) / (10000 + CONFIG.taxBp));
  return { discount, total, tax };
}

/* ---------- time ---------- */
const HOUR = 3600_000;
const DAY = 86400_000;
const stamp = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';           // UTC, second precision
const localDay = (isoStr) => new Date(Date.parse(isoStr) + CONFIG.tzOffsetHours * HOUR).toISOString().slice(0, 10);

/* ---------- seed (same catalogue, PRNG and generator as server/seed.js) ---------- */
export const DEMO_ACCOUNTS = [
  { role: 'owner',   username: 'owner',   name: 'Khalid Al-Harthy' },
  { role: 'cashier', username: 'cashier', name: 'Salma Al-Rawahi' },
  { role: 'viewer',  username: 'viewer',  name: 'Yusuf Al-Lawati' },
];

// [sku, name, emoji, price(baisa), cost(baisa), stock, popularity weight]
const CATALOG = {
  'Hot Drinks': [
    ['HOT-ESP', 'Espresso', '☕', 800, 160, 200, 5],
    ['HOT-AME', 'Americano', '🥃', 1000, 180, 200, 6],
    ['HOT-CAP', 'Cappuccino', '☕', 1400, 320, 200, 9],
    ['HOT-LAT', 'Flat White', '🥛', 1500, 340, 200, 8],
    ['HOT-KAR', 'Karak Chai', '🫖', 500, 110, 300, 12],
    ['HOT-QAH', 'Omani Qahwa', '🫗', 600, 120, 150, 4],
    ['HOT-CHO', 'Hot Chocolate', '🍫', 1400, 380, 120, 3],
  ],
  'Cold Drinks': [
    ['CLD-ILT', 'Iced Latte', '🧊', 1600, 360, 150, 8],
    ['CLD-SPA', 'Iced Spanish Latte', '🥤', 1800, 420, 150, 9],
    ['CLD-ORA', 'Fresh Orange Juice', '🍊', 1500, 520, 80, 5],
    ['CLD-LMN', 'Lemon & Mint', '🍋', 1300, 280, 100, 5],
    ['CLD-WAT', 'Mineral Water', '💧', 300, 90, 400, 7],
  ],
  'Bakery': [
    ['BAK-CRO', 'Butter Croissant', '🥐', 700, 210, 60, 10],
    ['BAK-CHO', 'Chocolate Croissant', '🥐', 900, 290, 50, 7],
    ['BAK-CHE', 'Cheese Manakish', '🫓', 600, 190, 40, 6],
    ['BAK-ZAT', 'Zaatar Manakish', '🫓', 500, 140, 40, 5],
    ['BAK-DAT', 'Date Cake', '🍰', 1100, 330, 30, 5],
    ['BAK-CIN', 'Cinnamon Roll', '🍥', 1000, 280, 30, 5],
    ['BAK-MUF', 'Blueberry Muffin', '🧁', 800, 240, 4, 4],
  ],
  'Retail': [
    ['RET-LUB', 'Luban Blend 250g', '🫘', 4500, 2100, 25, 1],
    ['RET-ETH', 'Ethiopia Single Origin 250g', '🌱', 5200, 2600, 18, 1],
    ['RET-MUG', 'Ceramic Mug', '🏺', 3500, 1400, 3, 1],
    ['RET-DAT', 'Omani Dates Box', '🌴', 3000, 1500, 22, 1],
  ],
};

// Deterministic PRNG so every fresh demo looks the same.
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emptyState(nowMs) {
  return {
    v: VERSION,
    seeded_at: stamp(nowMs),
    seq: { users: 0, categories: 0, products: 0, orders: 0, audit: 0 },
    users: [], categories: [], products: [], orders: [], audit: [],
    session: null,
  };
}

const nextId = (S, table) => ++S.seq[table];

function addAudit(S, nowMs, userId, action, detail = '') {
  S.audit.push({ id: nextId(S, 'audit'), user_id: userId ?? null, action, detail, created_at: stamp(nowMs) });
}

export function seedState(nowMs) {
  const S = emptyState(nowMs);
  const created = stamp(nowMs);
  const ids = {};
  for (const a of DEMO_ACCOUNTS) {
    const id = nextId(S, 'users');
    S.users.push({ id, username: a.username, name: a.name, role: a.role, active: true, created_at: created });
    ids[a.role] = id;
  }

  const products = [];
  let sort = 0;
  for (const [cat, rows] of Object.entries(CATALOG)) {
    const cid = nextId(S, 'categories');
    S.categories.push({ id: cid, name: cat, sort: sort++ });
    for (const [sku, name, emoji, price, cost, stock, weight] of rows) {
      const id = nextId(S, 'products');
      S.products.push({ id, sku, name, emoji, category_id: cid, price, cost, stock, low_stock: stock > 100 ? 20 : 5, active: true });
      products.push({ id, name, price, cost, stock, weight });
    }
  }

  // Two weeks of believable history so the reports are not empty on first launch.
  const rand = rng(42);
  const pickProduct = () => {
    const total = products.reduce((s, p) => s + p.weight, 0);
    let r = rand() * total;
    for (const p of products) { r -= p.weight; if (r <= 0) return p; }
    return products[0];
  };
  const nowLocal = new Date(nowMs + CONFIG.tzOffsetHours * HOUR);

  for (let back = 13; back >= 0; back--) {
    const day = new Date(Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() - back));
    const weekend = [5, 6].includes(day.getUTCDay()); // Fri/Sat busiest in Oman
    const count = Math.round((weekend ? 38 : 26) * (0.8 + rand() * 0.5));
    const slots = [];
    for (let i = 0; i < count; i++) slots.push(7 * 60 + Math.floor(rand() * 15 * 60));
    slots.sort((a, b) => a - b);
    for (const minute of slots) {
      const localMs = day.getTime() + minute * 60_000;
      if (localMs > nowLocal.getTime()) continue;
      const utcMs = localMs - CONFIG.tzOffsetHours * HOUR + Math.floor(rand() * 60) * 1000;
      const at = stamp(utcMs);

      const lines = new Map();
      const n = 1 + Math.floor(rand() * 3.4);
      for (let i = 0; i < n; i++) {
        const p = pickProduct();
        lines.set(p, (lines.get(p) || 0) + 1 + (rand() < 0.2 ? 1 : 0));
      }
      const subtotal = [...lines].reduce((s, [p, q]) => s + p.price * q, 0);
      const pct = rand() < 0.07 ? (rand() < 0.5 ? 5 : 10) : 0;
      const { discount, total, tax } = computeTotals(subtotal, pct);
      const method = rand() < 0.58 ? 'card' : 'cash';
      const tendered = method === 'card' ? total : Math.ceil(total / 1000) * 1000 + (rand() < 0.4 ? 4000 : 0);
      const uid = rand() < 0.15 ? ids.owner : ids.cashier;
      const refunded = rand() < 0.02;
      S.orders.push({
        id: nextId(S, 'orders'), user_id: uid, status: refunded ? 'refunded' : 'completed',
        subtotal, discount_pct: pct, discount, total, tax, payment_method: method, tendered, change_due: tendered - total,
        idem_key: null, created_at: at,
        refunded_at: refunded ? at : null, refunded_by: refunded ? ids.owner : null,
        refund_reason: refunded ? 'Customer changed their mind' : null,
        items: [...lines].map(([p, q]) => ({ product_id: p.id, name: p.name, qty: q, unit_price: p.price, unit_cost: p.cost })),
      });
    }
  }

  addAudit(S, nowMs, ids.owner, 'system.seed', 'Demo data created');
  return S;
}

/* ---------- validation helpers ---------- */
const str = (v, name, { min = 1, max = 100 } = {}) => {
  if (typeof v !== 'string') throw bad(`${name} is required`);
  const t = v.trim();
  if (t.length < min || t.length > max) throw bad(`${name} must be ${min}–${max} characters`);
  return t;
};
const int = (v, name, { min = 0, max = 100_000_000 } = {}) => {
  if (!Number.isInteger(v) || v < min || v > max) throw bad(`${name} must be a whole number between ${min} and ${max}`);
  return v;
};
const isInt = (v) => Number.isInteger(v);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/* ---------- the store ---------- */
export function createStore({ storage = globalThis.localStorage, key = STORAGE_KEY, now = () => Date.now() } = {}) {
  let S = null;
  let lastRaw = null; // what we last read from / wrote to storage

  const readRaw = () => { try { return storage ? storage.getItem(key) : null; } catch { return null; } };

  function save() {
    const raw = JSON.stringify(S);
    try {
      if (storage) { storage.setItem(key, raw); lastRaw = raw; }
    } catch { /* storage full or blocked: keep working from memory */ }
  }

  /** Load the latest copy (another tab may have written), seeding on first visit or after a reset. */
  function load() {
    const raw = readRaw();
    if (S && raw === lastRaw) return;
    if (raw) {
      try {
        const d = JSON.parse(raw);
        if (d && d.v === VERSION && Array.isArray(d.orders)) { S = d; lastRaw = raw; return; }
      } catch { /* corrupt: fall through and re-seed */ }
    }
    S = seedState(now());
    save();
  }

  function reset() {
    try { storage?.removeItem(key); } catch { /* ignore */ }
    S = null; lastRaw = null;
    load();
  }

  /* ----- lookups ----- */
  const userById = (id) => S.users.find((u) => u.id === id);
  const productById = (id) => S.products.find((p) => p.id === id);
  const categoryById = (id) => S.categories.find((c) => c.id === id);
  const audit = (userId, action, detail) => addAudit(S, now(), userId, action, detail);

  function sessionUser() {
    const u = S.session ? userById(S.session.userId) : null;
    return u && u.active ? { id: u.id, username: u.username, name: u.name, role: u.role } : null;
  }

  /** The account a role button signs in as: the seeded demo account if it still fits, else any active member with that role. */
  function accountForRole(role) {
    const demo = DEMO_ACCOUNTS.find((a) => a.role === role);
    const seeded = S.users.find((u) => u.username === demo?.username);
    if (seeded && seeded.active && seeded.role === role) return seeded;
    return S.users.filter((u) => u.active && u.role === role).sort((a, b) => a.id - b.id)[0] || null;
  }

  const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, perms: ROLE_PERMS[u.role] });
  const clientConfig = (u) => ({
    store_name: CONFIG.storeName, currency: CONFIG.currency, decimals: CONFIG.decimals,
    tax_bp: CONFIG.taxBp, max_discount_pct: maxDiscountPct(u),
  });

  /* ----- products ----- */
  function productRow(p, withCost) {
    const out = { id: p.id, sku: p.sku, name: p.name, emoji: p.emoji, category_id: p.category_id, category: categoryById(p.category_id)?.name,
      price: p.price, stock: p.stock, low_stock: p.low_stock, active: !!p.active };
    if (withCost) out.cost = p.cost;
    return out;
  }
  const catSort = (p) => categoryById(p.category_id)?.sort ?? 0;

  function readProduct(body, existing) {
    const cat = body.category_id ?? existing?.category_id;
    if (!isInt(cat) || !categoryById(cat)) throw bad('Choose a category');
    return {
      sku: str(body.sku ?? existing?.sku, 'SKU', { max: 24 }).toUpperCase(),
      name: str(body.name ?? existing?.name, 'Name', { max: 60 }),
      emoji: String(body.emoji ?? existing?.emoji ?? '').trim().slice(0, 8),
      category_id: cat,
      price: int(body.price ?? existing?.price, 'Price', { max: 10_000_000 }),
      cost: int(body.cost ?? existing?.cost ?? 0, 'Cost', { max: 10_000_000 }),
      low_stock: int(body.low_stock ?? existing?.low_stock ?? 5, 'Low-stock level', { max: 100_000 }),
      active: !!(body.active ?? (existing ? existing.active : true)),
    };
  }
  const skuTaken = (sku, exceptId) => S.products.some((p) => p.id !== exceptId && p.sku.toUpperCase() === sku.toUpperCase());

  /* ----- orders ----- */
  /** Order shape sent to clients. Never includes cost data. */
  function getOrder(id) {
    const o = S.orders.find((x) => x.id === id);
    if (!o) return null;
    return {
      id: o.id, status: o.status, created_at: o.created_at,
      subtotal: o.subtotal, discount_pct: o.discount_pct, discount: o.discount, total: o.total, tax: o.tax,
      payment_method: o.payment_method, tendered: o.tendered, change: o.change_due,
      cashier: { id: o.user_id, name: userById(o.user_id)?.name },
      refunded_at: o.refunded_at, refund_reason: o.refund_reason,
      items: o.items.map((i) => ({ product_id: i.product_id, name: i.name, qty: i.qty, unit_price: i.unit_price, line_total: i.qty * i.unit_price })),
    };
  }

  function createOrder(user, input) {
    const maxDiscount = maxDiscountPct(user);
    const { items, discount_pct = 0, payment_method, tendered, idempotency_key } = input ?? {};

    if (!Array.isArray(items) || items.length === 0) throw bad('Add at least one item');
    if (items.length > 100) throw bad('Too many lines in one sale');
    const merged = new Map();
    for (const it of items) {
      if (!isInt(it?.product_id) || !isInt(it?.qty) || it.qty < 1 || it.qty > 999) throw bad('Invalid item');
      merged.set(it.product_id, (merged.get(it.product_id) || 0) + it.qty);
    }

    const pct = Number(discount_pct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw bad('Invalid discount');
    if (pct > maxDiscount) throw new HttpError(403, `Your role can discount up to ${maxDiscount}%`, 'discount_limit');
    if (!['cash', 'card'].includes(payment_method)) throw bad('Choose cash or card');
    if (idempotency_key != null && (typeof idempotency_key !== 'string' || idempotency_key.length > 64)) throw bad('Invalid idempotency key');

    if (idempotency_key) {
      const dup = S.orders.find((o) => o.user_id === user.id && o.idem_key === idempotency_key);
      if (dup) return getOrder(dup.id);
    }

    const lines = [];
    for (const [pid, qty] of merged) {
      const p = productById(pid);
      if (!p || !p.active) throw conflict('An item is no longer available', 'unavailable');
      if (p.stock < qty) throw conflict(`Only ${p.stock} left of ${p.name}`, 'insufficient_stock');
      lines.push({ p, qty });
    }

    const subtotal = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    const { discount, total, tax } = computeTotals(subtotal, pct);

    let paid = total;
    let change = 0;
    if (payment_method === 'cash') {
      if (!isInt(tendered) || tendered < total) throw bad('Cash tendered is less than the total', 'underpaid');
      paid = tendered;
      change = tendered - total;
    }

    const id = nextId(S, 'orders');
    S.orders.push({
      id, user_id: user.id, status: 'completed', subtotal, discount_pct: pct, discount, total, tax,
      payment_method, tendered: paid, change_due: change, idem_key: idempotency_key ?? null, created_at: stamp(now()),
      refunded_at: null, refunded_by: null, refund_reason: null,
      items: lines.map(({ p, qty }) => ({ product_id: p.id, name: p.name, qty, unit_price: p.price, unit_cost: p.cost })),
    });
    for (const { p, qty } of lines) p.stock -= qty;
    audit(user.id, 'order.create', `#${id} total=${total} ${payment_method}`);
    return getOrder(id);
  }

  function listOrders({ userId = null, status, q, limit = 30, offset = 0 }) {
    let rows = S.orders;
    if (userId) rows = rows.filter((o) => o.user_id === userId);
    if (status === 'completed' || status === 'refunded') rows = rows.filter((o) => o.status === status);
    if (q) { const id = Number(String(q).replace(/\D/g, '')) || -1; rows = rows.filter((o) => o.id === id); }
    const sorted = [...rows].sort((a, b) => b.id - a.id);
    return {
      total: rows.length,
      orders: sorted.slice(offset, offset + limit).map((o) => ({
        id: o.id, status: o.status, total: o.total, payment_method: o.payment_method,
        created_at: o.created_at, cashier: userById(o.user_id)?.name, item_count: o.items.reduce((s, i) => s + i.qty, 0),
      })),
    };
  }

  function refundOrder(user, orderId, reason) {
    const why = String(reason ?? '').trim();
    if (why.length < 3 || why.length > 200) throw bad('Give a reason (3–200 characters)');
    const o = S.orders.find((x) => x.id === orderId);
    if (!o) throw notFound('Order not found');
    if (o.status !== 'completed') throw conflict('Order is already refunded', 'already_refunded');
    o.status = 'refunded';
    o.refunded_at = stamp(now());
    o.refunded_by = user.id;
    o.refund_reason = why;
    for (const it of o.items) { const p = productById(it.product_id); if (p) p.stock += it.qty; }
    audit(user.id, 'order.refund', `#${orderId} total=${o.total} reason=${why}`);
    return getOrder(orderId);
  }

  /* ----- reports ----- */
  function summary({ days = 7, includeProfit = false }) {
    const localDate = (offsetDays = 0) => new Date(now() + CONFIG.tzOffsetHours * HOUR - offsetDays * DAY).toISOString().slice(0, 10);
    const start = localDate(days - 1);
    const today = localDate(0);
    const inRange = (o) => localDay(o.created_at) >= start;
    const completed = S.orders.filter((o) => o.status === 'completed' && inRange(o));

    const byDay = new Map();
    for (const o of completed) {
      const d = localDay(o.created_at);
      const r = byDay.get(d) || { n: 0, revenue: 0, tax: 0, cogs: 0, items: 0 };
      r.n++; r.revenue += o.total; r.tax += o.tax;
      for (const i of o.items) { r.cogs += i.qty * i.unit_cost; r.items += i.qty; }
      byDay.set(d, r);
    }
    const rows = [...byDay.values()];

    const daily = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = localDate(i);
      const r = byDay.get(d);
      const row = { date: d, orders: r?.n ?? 0, revenue: r?.revenue ?? 0 };
      if (includeProfit) row.profit = r ? r.revenue - r.tax - r.cogs : 0;
      daily.push(row);
    }

    const sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
    const t = byDay.get(today);
    const out = {
      days,
      today: { orders: t?.n ?? 0, revenue: t?.revenue ?? 0, items: t?.items ?? 0, avg_ticket: t?.n ? Math.round(t.revenue / t.n) : 0 },
      range: { orders: sum('n'), revenue: sum('revenue'), avg_ticket: sum('n') ? Math.round(sum('revenue') / sum('n')) : 0 },
      daily,
    };
    if (includeProfit) {
      out.today.profit = t ? t.revenue - t.tax - t.cogs : 0;
      out.range.profit = sum('revenue') - sum('tax') - sum('cogs');
    }

    const refunded = S.orders.filter((o) => o.status === 'refunded' && inRange(o));
    out.refunds = { n: refunded.length, amount: refunded.reduce((s, o) => s + o.total, 0) };

    const prod = new Map();
    const cats = new Map();
    for (const o of completed) {
      for (const i of o.items) {
        const p = productById(i.product_id);
        const e = prod.get(i.product_id) || { product_id: i.product_id, name: i.name, emoji: p?.emoji ?? '', qty: 0, sales: 0 };
        e.name = i.name; e.qty += i.qty; e.sales += i.qty * i.unit_price;
        prod.set(i.product_id, e);
        const c = categoryById(p?.category_id);
        if (c) {
          const ce = cats.get(c.id) || { name: c.name, sales: 0 };
          ce.sales += i.qty * i.unit_price;
          cats.set(c.id, ce);
        }
      }
    }
    // Ties are broken by higher product id first, which is the order the original SQLite query returned.
    out.top_products = [...prod.values()].sort((a, b) => b.qty - a.qty || b.product_id - a.product_id).slice(0, 6)
      .map(({ name, emoji, qty, sales }) => ({ name, emoji, qty, sales }));

    const pay = new Map();
    for (const o of completed) {
      const e = pay.get(o.payment_method) || { method: o.payment_method, n: 0, amount: 0 };
      e.n++; e.amount += o.total;
      pay.set(o.payment_method, e);
    }
    out.payments = [...pay.values()].sort((a, b) => cmp(a.method, b.method));
    out.categories = [...cats.values()].sort((a, b) => b.sales - a.sales);

    // Sales by local hour across the range (for the "busiest hours" chart).
    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, revenue: 0 }));
    for (const o of completed) {
      const h = new Date(Date.parse(o.created_at) + CONFIG.tzOffsetHours * HOUR).getUTCHours();
      hourly[h].orders++; hourly[h].revenue += o.total;
    }
    out.hourly = hourly;

    // The equal-length period just before this one, for trend deltas. Zero when there is no history that far back.
    const prevStart = localDate(2 * days - 1);
    const prevDone = S.orders.filter((o) => o.status === 'completed' && localDay(o.created_at) >= prevStart && localDay(o.created_at) < start);
    out.prev = { orders: prevDone.length, revenue: prevDone.reduce((s, o) => s + o.total, 0) };

    out.low_stock = S.products.filter((p) => p.active && p.stock <= p.low_stock)
      .sort((a, b) => a.stock - b.stock || cmp(a.name, b.name)).slice(0, 8)
      .map(({ id, name, emoji, stock, low_stock }) => ({ id, name, emoji, stock, low_stock }));
    return out;
  }

  /* ----- users ----- */
  const userRow = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, active: !!u.active, created_at: u.created_at });

  /* ---------- route table ---------- */
  const routes = [];
  // perm: null = public, 'auth' = any signed-in user, string = permission, array = any of
  const route = (method, p, perm, handler) =>
    routes.push({ method, perm, handler, re: new RegExp('^' + p.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$') });

  route('GET', '/demo', null, () => ({
    enabled: true,
    accounts: ROLES.map((role) => {
      const u = accountForRole(role);
      return { role, username: u?.username ?? null, name: u?.name ?? null };
    }),
  }));

  // Demo sign-in: one click per role, no password.
  route('POST', '/login', null, ({ body }) => {
    const role = body?.role;
    if (!ROLES.includes(role)) throw bad('Choose a role');
    const u = accountForRole(role);
    if (!u) throw conflict(`No active ${ROLE_LABEL[role]} on the team. Sign in as Owner to re-enable one, or reset the demo.`, 'no_account');
    S.session = { userId: u.id };
    audit(u.id, 'login.ok');
    return { user: publicUser(u), config: clientConfig(u) };
  });

  route('POST', '/logout', null, () => { S.session = null; return { ok: true }; });

  route('GET', '/me', 'auth', ({ user }) => ({ user: publicUser(user), config: clientConfig(user) }));

  /* --- catalog --- */
  route('GET', '/categories', 'auth', () =>
    [...S.categories].sort((a, b) => a.sort - b.sort || cmp(a.name, b.name)).map(({ id, name }) => ({ id, name })));

  route('GET', '/products', 'products.read', ({ user, query }) => {
    const all = can(user, 'products.write') && query.get('all') === '1';
    return S.products.filter((p) => all || p.active)
      .sort((a, b) => catSort(a) - catSort(b) || cmp(a.name, b.name))
      .map((p) => productRow(p, can(user, 'products.cost')));
  });

  route('POST', '/products', 'products.write', ({ user, body }) => {
    const b = body ?? {};
    const p = readProduct(b, null);
    const stock = int(b.stock ?? 0, 'Stock', { max: 1_000_000 });
    if (skuTaken(p.sku)) throw conflict('That SKU already exists', 'duplicate_sku');
    const row = { id: nextId(S, 'products'), ...p, stock };
    S.products.push(row);
    audit(user.id, 'product.create', `${p.sku} ${p.name}`);
    return { status: 201, body: productRow(row, true) };
  });

  route('PATCH', '/products/:id', 'products.write', ({ user, params, body }) => {
    const existing = productById(Number(params.id));
    if (!existing) throw notFound('Product not found');
    const p = readProduct(body ?? {}, existing);
    if (skuTaken(p.sku, existing.id)) throw conflict('That SKU already exists', 'duplicate_sku');
    Object.assign(existing, p);
    audit(user.id, 'product.update', `${p.sku} price=${p.price} active=${p.active ? 1 : 0}`);
    return productRow(existing, true);
  });

  route('POST', '/products/:id/stock', 'products.write', ({ user, params, body }) => {
    const delta = int(body?.delta, 'Change', { min: -100_000, max: 100_000 });
    if (delta === 0) throw bad('Change cannot be zero');
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 100) : '';
    const p = productById(Number(params.id));
    if (!p) throw notFound('Product not found');
    if (p.stock + delta < 0) throw conflict(`Only ${p.stock} in stock`, 'insufficient_stock');
    p.stock += delta;
    audit(user.id, 'stock.adjust', `${p.sku} ${delta > 0 ? '+' : ''}${delta} ${reason}`.trim());
    return productRow(p, true);
  });

  /* --- orders --- */
  route('POST', '/orders', 'pos.sell', ({ user, body }) => ({ status: 201, body: createOrder(user, body) }));

  route('GET', '/orders', ['orders.read', 'orders.read.own'], ({ user, query }) => {
    const limit = Math.min(Math.max(parseInt(query.get('limit')) || 30, 1), 100);
    const offset = Math.max(parseInt(query.get('offset')) || 0, 0);
    return listOrders({
      userId: can(user, 'orders.read') ? null : user.id, // cashiers only ever see their own sales
      status: query.get('status'), q: query.get('q'), limit, offset,
    });
  });

  route('GET', '/orders/:id', ['orders.read', 'orders.read.own'], ({ user, params }) => {
    const o = getOrder(Number(params.id));
    if (!o || (!can(user, 'orders.read') && o.cashier.id !== user.id)) throw notFound('Order not found');
    return o;
  });

  route('POST', '/orders/:id/refund', 'orders.refund', ({ user, params, body }) => refundOrder(user, Number(params.id), body?.reason));

  /* --- reports --- */
  route('GET', '/reports/summary', 'reports.read', ({ user, query }) => {
    const days = [7, 14, 30].includes(Number(query.get('days'))) ? Number(query.get('days')) : 7;
    return summary({ days, includeProfit: can(user, 'reports.profit') });
  });

  /* --- users --- */
  route('GET', '/users', 'users.manage', () =>
    [...S.users].sort((a, b) => Number(b.active) - Number(a.active) || cmp(a.role, b.role) || cmp(a.name, b.name)).map(userRow));

  route('POST', '/users', 'users.manage', ({ user, body }) => {
    const username = str(body?.username, 'Username', { min: 3, max: 32 }).toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(username)) throw bad('Username can use letters, numbers, dot, dash and underscore');
    const name = str(body?.name, 'Name', { max: 60 });
    if (!ROLES.includes(body?.role)) throw bad('Choose a role');
    if (S.users.some((u) => u.username.toLowerCase() === username)) throw conflict('That username is taken', 'duplicate_username');
    const row = { id: nextId(S, 'users'), username, name, role: body.role, active: true, created_at: stamp(now()) };
    S.users.push(row);
    audit(user.id, 'user.create', `${username} (${body.role})`);
    return { status: 201, body: userRow(row) };
  });

  route('PATCH', '/users/:id', 'users.manage', ({ user, params, body }) => {
    const id = Number(params.id);
    const target = userById(id);
    if (!target) throw notFound('User not found');
    const name = body?.name !== undefined ? str(body.name, 'Name', { max: 60 }) : target.name;
    const role = body?.role !== undefined ? body.role : target.role;
    const active = body?.active !== undefined ? !!body.active : target.active;
    if (!ROLES.includes(role)) throw bad('Choose a role');

    const losesOwner = target.role === 'owner' && target.active && (role !== 'owner' || !active);
    if (losesOwner) {
      if (id === user.id) throw conflict('You cannot demote or deactivate your own account', 'self_lockout');
      if (S.users.filter((u) => u.role === 'owner' && u.active).length <= 1) throw conflict('There must be at least one active owner', 'last_owner');
    }
    Object.assign(target, { name, role, active });
    audit(user.id, 'user.update', `${target.username} role=${role} active=${active ? 1 : 0}`);
    return userRow(target);
  });

  route('GET', '/audit', 'users.manage', () =>
    [...S.audit].sort((a, b) => b.id - a.id).slice(0, 40)
      .map((a) => ({ id: a.id, action: a.action, detail: a.detail, created_at: a.created_at, user_name: userById(a.user_id)?.name ?? null })));

  /* ---------- request pipeline ---------- */
  const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v))); // behave like a JSON API: callers never hold live state

  function dispatch(method, path, body) {
    load();
    const url = new URL(path, 'http://pos.local');
    const pathname = url.pathname.replace(/^\/api(?=\/)/, '');
    const match = routes.map((r) => ({ r, m: r.method === method && r.re.exec(pathname) })).find((x) => x.m);
    if (!match) {
      if (routes.some((r) => r.re.test(pathname))) throw new HttpError(405, 'Method not allowed');
      throw notFound('Unknown endpoint');
    }
    const { r, m } = match;
    const user = sessionUser();
    if (r.perm) {
      if (!user) throw new HttpError(401, 'Please sign in', 'unauthenticated');
      if (r.perm !== 'auth') {
        const ok = Array.isArray(r.perm) ? canAny(user, r.perm) : can(user, r.perm);
        if (!ok) throw forbidden();
      }
    }
    const input = method === 'GET' ? undefined : clone(body);
    if (method === 'GET') return wrap(r.handler({ user, body: input, params: m.groups ?? {}, query: url.searchParams }));

    // Writes run as a transaction: any error rolls the whole state back.
    const snapshot = JSON.stringify(S);
    try {
      const result = wrap(r.handler({ user, body: input, params: m.groups ?? {}, query: url.searchParams }));
      save();
      return result;
    } catch (err) {
      S = JSON.parse(snapshot);
      throw err;
    }
  }
  const wrap = (result) =>
    result && typeof result === 'object' && 'status' in result && 'body' in result
      ? { status: result.status, data: clone(result.body) }
      : { status: 200, data: clone(result) };

  /** Never throws for API errors: returns { status, data } like an HTTP response. */
  function handle(method, path, body) {
    try {
      return dispatch(String(method).toUpperCase(), path, body);
    } catch (err) {
      if (err instanceof HttpError) return { status: err.status, data: { error: err.message, code: err.code } };
      console.error(err);
      return { status: 500, data: { error: 'Something went wrong' } };
    }
  }

  /** Returns the response data, or throws HttpError (status, code) for 4xx/5xx. */
  function request(method, path, body) {
    const res = handle(method, path, body);
    if (res.status >= 400) throw new HttpError(res.status, res.data?.error || 'Request failed', res.data?.code);
    return res.data;
  }

  return {
    handle,
    request,
    reset,
    /** Raw state, for tests and debugging only. */
    _state: () => { load(); return S; },
  };
}
