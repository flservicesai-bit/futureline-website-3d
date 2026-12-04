/*
 * In-browser "server" for the Stockroom (warehouse & stock control) demo.
 *
 * A port of the original Next.js + SQLite app's server actions and queries to a plain ES module:
 * products with stock = sum of stock movements, factory shipments with landed cost (factory price
 * converted to OMR + freight/customs/clearing split by value), "Receive into stock" with weighted
 * average cost, sales that refuse to oversell, and stock adjustments. Data lives in one versioned
 * localStorage key. There is no password: sign-in is one click per role.
 *
 *   const store = createStore();
 *   store.handle('GET', '/products')   // -> { status, data } (never throws for API errors)
 *   store.reset()                       // wipe and re-seed
 */

export const STORAGE_KEY = 'fl-warehouse-demo:v1';
const VERSION = 1;

export const CONFIG = {
  company: 'Trailhead Outdoor Supply',
  tagline: 'Stock · Shipments · Sales',
  location: 'Muscat · Sultanate of Oman',
  currency: 'OMR',
  usdToOmr: 0.3845, // the OMR is pegged to the US dollar
  tzOffsetHours: 4, // Asia/Muscat
};

/* ---------- errors ---------- */
export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const bad = (m, code) => new HttpError(400, m, code);
const forbidden = (m = 'Your role cannot do that') => new HttpError(403, m, 'forbidden');
const notFound = (m = 'Not found') => new HttpError(404, m, 'not_found');
const conflict = (m, code) => new HttpError(409, m, code);

/* ---------- roles ---------- */
const ALL = [
  'products.read', 'products.write', 'stock.adjust', 'costs.read', 'export',
  'shipments.read', 'shipments.write', 'shipments.receive',
  'sales.read', 'sales.write', 'sales.delete', 'profit.read',
];
export const ROLE_PERMS = {
  owner: ALL,
  warehouse: ['products.read', 'stock.adjust', 'costs.read', 'export', 'shipments.read', 'shipments.write', 'shipments.receive'],
  sales: ['products.read', 'sales.read', 'sales.write'],
};
export const DEMO_ACCOUNTS = [
  { role: 'owner', name: 'Majid Al-Hinai' },
  { role: 'warehouse', name: 'Rashid Al-Kindi' },
  { role: 'sales', name: 'Huda Al-Balushi' },
];
const can = (user, perm) => !!user && ROLE_PERMS[user.role]?.includes(perm);

/* ---------- reference lists (same shape as the original's constants) ---------- */
export const GEAR_CATEGORIES = ['tent', 'cooler', 'grill', 'furniture', 'sleeping', 'shade'];
export const ACCESSORY_CATEGORIES = ['lighting', 'tent_acc', 'cooking', 'water', 'bags', 'other'];
export const COUNTRIES = ['OM', 'AE', 'SA', 'QA', 'BH', 'KW', 'OTHER'];
export const CHANNELS = ['store', 'instagram', 'whatsapp', 'website', 'wholesale', 'other'];
export const SHIPMENT_STATUSES = ['ordered', 'production', 'shipped', 'arrived', 'received', 'cancelled'];
const OPEN = (s) => s.status !== 'received' && s.status !== 'cancelled';

/* ---------- maths ---------- */
const r3 = (n) => Math.round(n * 1000) / 1000;
const r6 = (n) => Math.round(n * 1e6) / 1e6;

/** Landed cost per unit: factory price in OMR + this line's share of the extras, split by line value. */
export function landedUnitCosts(items, usdToOmr, extrasOmr) {
  const values = items.map((i) => Math.max(0, i.qty) * Math.max(0, i.unitCostUsd));
  const totalValue = values.reduce((a, b) => a + b, 0);
  const totalQty = items.reduce((a, i) => a + Math.max(0, i.qty), 0);
  return items.map((item, idx) => {
    if (item.qty <= 0) return 0;
    const share = totalValue > 0 ? values[idx] / totalValue : totalQty > 0 ? item.qty / totalQty : 0;
    return item.unitCostUsd * usdToOmr + (extrasOmr * share) / item.qty;
  });
}
export const saleTotal = (s) => s.subtotal - s.discountOmr + s.deliveryOmr;
export const saleProfit = (s) => s.subtotal - s.cost - s.discountOmr; // delivery is pass-through

/* ---------- time ---------- */
const HOUR = 3600_000;
const DAY = 86400_000;
const stamp = (ms) => new Date(ms).toISOString().slice(0, 19) + 'Z';
export const localDate = (ms) => new Date(ms + CONFIG.tzOffsetHours * HOUR).toISOString().slice(0, 10);

/* ---------- validation ---------- */
const text = (v, max = 120) => String(v ?? '').trim().slice(0, max);
function reqText(v, label, max = 120) {
  const s = text(v, max);
  if (!s) throw bad(`${label} is required`);
  return s;
}
function num(v, label, { min = 0, max = 1e7, int = false, optional = false } = {}) {
  if (v === '' || v == null) {
    if (optional) return null;
    v = 0;
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
    throw bad(`${label} must be ${int ? 'a whole number' : 'a number'}${min > 0 ? ` of at least ${min}` : min === 0 ? ' (0 or more)' : ''}`);
  }
  return n;
}
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !Number.isNaN(Date.parse(s));
function date(v, label, optional = false) {
  if ((v === '' || v == null) && optional) return null;
  if (!isDate(v)) throw bad(`${label} needs a valid date`);
  return v;
}

/* ---------- seed ---------- */
// [sku, name, type, category, color, size, weightKg, factory USD, price OMR, reorder level, opening qty, popularity]
const CATALOG = [
  ['TH-TNT-4P', 'Ridge 4-Person Dome Tent', 'gear', 'tent', 'Olive', '240 × 240 × 150 cm', 6.2, 48, 39, 6, 10, 5],
  ['TH-TNT-2P', 'Ridge 2-Person Trekking Tent', 'gear', 'tent', 'Sand', '210 × 140 × 110 cm', 2.9, 32, 27.5, 6, 8, 4],
  ['TH-CLR-45', 'Frost 45 L Hard Cooler', 'gear', 'cooler', 'White', '66 × 41 × 42 cm', 8.4, 36.5, 32, 8, 12, 6],
  ['TH-CLR-25', 'Frost 25 L Hard Cooler', 'gear', 'cooler', 'Blue', '50 × 33 × 36 cm', 5.1, 24, 21, 8, 10, 4],
  ['TH-GRL-PRT', 'Ember Portable Charcoal Grill', 'gear', 'grill', 'Black', '45 × 30 × 38 cm', 4.6, 18.75, 16.5, 5, 9, 4],
  ['TH-CHR-FLD', 'Dune Folding Camp Chair', 'gear', 'furniture', 'Navy', '52 × 50 × 88 cm', 2.4, 7.2, 7.5, 20, 30, 9],
  ['TH-TBL-ALU', 'Dune Aluminium Camp Table', 'gear', 'furniture', 'Silver', '90 × 60 × 70 cm', 4.8, 14, 13, 6, 8, 3],
  ['TH-SLP-10C', 'Nomad Sleeping Bag 10 °C', 'gear', 'sleeping', 'Grey', '220 × 80 cm', 1.6, 11.5, 11, 12, 16, 5],
  ['TH-GZB-3X3', 'Shade 3 × 3 m Pop-up Gazebo', 'gear', 'shade', 'Beige', '300 × 300 × 260 cm', 14.5, 42, 38, 4, 6, 3],
  ['TH-LNT-LED', 'Glow LED Lantern', 'accessory', 'lighting', 'Black', '', null, 4.1, 4.5, 25, 40, 8],
  ['TH-HDT-300', 'Glow 300 lm Head Torch', 'accessory', 'lighting', 'Orange', '', null, 2.6, 3.2, 25, 35, 8],
  ['TH-STK-12', 'Steel Tent Stakes (12-pack)', 'accessory', 'tent_acc', '', '', null, 1.8, 2, 30, 50, 5],
  ['TH-GSH-3X4', 'Waterproof Ground Sheet 3 × 4 m', 'accessory', 'tent_acc', 'Green', '', null, 5.4, 5.5, 10, 12, 3],
  ['TH-STV-GAS', 'Compact Gas Stove', 'accessory', 'cooking', 'Silver', '', null, 9.8, 10.5, 8, 14, 5],
  ['TH-CKW-4PC', 'Camp Cookware Set (4 pc)', 'accessory', 'cooking', 'Grey', '', null, 6.9, 7.9, 10, 14, 4],
  ['TH-JRC-20L', 'Collapsible Water Can 20 L', 'accessory', 'water', 'Blue', '', null, 3.2, 3.5, 15, 25, 4],
  ['TH-DRY-20L', 'Roll-top Dry Bag 20 L', 'accessory', 'bags', 'Yellow', '', null, 3.9, 4.2, 15, 24, 4],
];

const SUPPLIER_A = 'Eastport Camping Goods Co.';
const SUPPLIER_B = 'Harborline Outdoor Manufacturing';

// Factory orders: [days ago ordered, status, days ago received / ETA offset, supplier, container, freight, customs, other, [[sku, qty]]]
const SHIPMENTS = [
  [112, 'received', 92, SUPPLIER_A, 'TRLU 418230-6', 680, 410, 120,
    [['TH-TNT-4P', 20], ['TH-TNT-2P', 16], ['TH-CLR-45', 18], ['TH-CLR-25', 14], ['TH-CHR-FLD', 50], ['TH-TBL-ALU', 12], ['TH-GRL-PRT', 12], ['TH-GZB-3X3', 8], ['TH-SLP-10C', 24]]],
  [80, 'received', 58, SUPPLIER_B, 'HBLU 220517-3', 260, 150, 60,
    [['TH-LNT-LED', 95], ['TH-HDT-300', 78], ['TH-STK-12', 80], ['TH-GSH-3X4', 24], ['TH-STV-GAS', 28], ['TH-CKW-4PC', 24], ['TH-JRC-20L', 30], ['TH-DRY-20L', 30]]],
  [45, 'received', 18, SUPPLIER_A, 'TRLU 506114-2', 450, 260, 90,
    [['TH-CHR-FLD', 30], ['TH-TNT-4P', 12], ['TH-CLR-45', 10], ['TH-GRL-PRT', 8], ['TH-SLP-10C', 14], ['TH-TBL-ALU', 6]]],
  [30, 'arrived', -1, SUPPLIER_B, 'HBLU 318842-0', 220, 120, 45,
    [['TH-LNT-LED', 100], ['TH-HDT-300', 80], ['TH-STV-GAS', 30], ['TH-DRY-20L', 40], ['TH-JRC-20L', 40]]],
  [20, 'shipped', 16, SUPPLIER_A, 'TRLU 602291-8', 390, 210, 70,
    [['TH-TNT-2P', 30], ['TH-GZB-3X3', 12], ['TH-CLR-25', 20], ['TH-TBL-ALU', 16]]],
  [6, 'production', 45, SUPPLIER_A, '', 0, 0, 0,
    [['TH-CHR-FLD', 100], ['TH-TNT-4P', 25], ['TH-SLP-10C', 30]]],
];

const CITIES = { OM: ['Muscat', 'Muscat', 'Muscat', 'Sohar', 'Salalah', 'Nizwa', 'Sur', 'Ibri'], AE: ['Dubai', 'Abu Dhabi', 'Al Ain'], SA: ['Riyadh', 'Dammam'], QA: ['Doha'], BH: ['Manama'], KW: ['Kuwait City'] };
const FIRST = ['Ahmed', 'Salim', 'Noura', 'Khalfan', 'Aisha', 'Yousef', 'Maryam', 'Talal', 'Hamed', 'Laila', 'Bader', 'Zainab', 'Omar', 'Fatma', 'Saeed', 'Reem'];
const LAST = ['A.', 'B.', 'H.', 'K.', 'M.', 'N.', 'R.', 'S.', 'Z.'];
const TRADE = ['Al Waha Camping Store', 'Highland Sports Trading', 'Coastline Leisure LLC', 'Summit Adventure Shop'];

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
    v: VERSION, seeded_at: stamp(nowMs),
    seq: { products: 0, movements: 0, shipments: 0, sales: 0 },
    products: [], movements: [], shipments: [], sales: [],
    session: null,
  };
}

/* ---------- core operations (shared by the seed and the API) ---------- */
const nextId = (S, t) => ++S.seq[t];
const onHand = (S, pid) => S.movements.reduce((a, m) => (m.productId === pid ? a + m.qty : a), 0);
const incoming = (S, pid) => S.shipments.filter(OPEN).reduce((a, s) => a + s.items.reduce((b, i) => (i.productId === pid ? b + i.qty : b), 0), 0);

function addMovement(S, atMs, m) {
  S.movements.push({ id: nextId(S, 'movements'), shipmentId: null, saleId: null, unitCostOmr: null, note: '', ...m, createdAt: stamp(atMs) });
}

function nextRef(S, list, prefix, pad, year) {
  const p = `${prefix}-${year}-`;
  const n = list.filter((x) => x.ref.startsWith(p)).reduce((a, x) => Math.max(a, parseInt(x.ref.slice(p.length), 10) || 0), 0) + 1;
  return p + String(n).padStart(pad, '0');
}

function doCreateProduct(S, atMs, d) {
  if (S.products.some((p) => !p.archived && p.sku.toUpperCase() === d.sku.toUpperCase())) throw conflict('Another product already uses this SKU', 'sku_taken');
  const startCost = d.openingCost ?? d.costUsd * CONFIG.usdToOmr;
  const p = {
    id: nextId(S, 'products'), sku: d.sku, name: d.name, type: d.type, category: d.category, color: d.color || '',
    size: d.size || '', weightKg: d.weightKg ?? null, supplier: d.supplier || '', costUsd: d.costUsd,
    avgCostOmr: r6(startCost), priceOmr: d.priceOmr, reorderLevel: d.reorderLevel, notes: d.notes || '',
    archived: false, createdAt: stamp(atMs),
  };
  S.products.push(p);
  if (d.openingQty > 0) addMovement(S, atMs, { productId: p.id, qty: d.openingQty, kind: 'opening', unitCostOmr: r6(startCost) });
  return p;
}

function doReceive(S, atMs, id) {
  const s = S.shipments.find((x) => x.id === id);
  if (!s) throw notFound('Shipment not found');
  if (s.status === 'received') throw conflict('This shipment was already received');
  if (s.status === 'cancelled') throw conflict('A cancelled shipment cannot be received');
  if (!s.items.length) throw bad('Add at least one item');
  const landed = landedUnitCosts(s.items, s.usdToOmr, s.freightOmr + s.customsOmr + s.otherOmr);
  s.items.forEach((item, idx) => {
    const p = S.products.find((x) => x.id === item.productId);
    const unitCost = landed[idx];
    const existing = Math.max(0, onHand(S, p.id));
    p.avgCostOmr = r6(existing > 0 ? (existing * p.avgCostOmr + item.qty * unitCost) / (existing + item.qty) : unitCost);
    addMovement(S, atMs, { productId: p.id, qty: item.qty, kind: 'receive', shipmentId: s.id, unitCostOmr: r6(unitCost) });
  });
  s.status = 'received';
  s.receivedAt = localDate(atMs);
  return s;
}

function doCreateSale(S, atMs, d) {
  const wanted = new Map();
  for (const i of d.items) wanted.set(i.productId, (wanted.get(i.productId) || 0) + i.qty);
  const costs = new Map();
  for (const [pid, qty] of wanted) {
    const p = S.products.find((x) => x.id === pid && !x.archived);
    if (!p) throw notFound('Product not found');
    const have = onHand(S, pid);
    if (have < qty) throw conflict(`Not enough stock for ${p.name} (available: ${have})`, 'insufficient_stock');
    costs.set(pid, p.avgCostOmr);
  }
  const sale = {
    id: nextId(S, 'sales'), ref: nextRef(S, S.sales, 'INV', 4, d.date.slice(0, 4)), date: d.date,
    customerName: d.customerName || '', customerPhone: d.customerPhone || '', country: d.country, city: d.city || '',
    channel: d.channel, discountOmr: d.discountOmr, deliveryOmr: d.deliveryOmr, notes: d.notes || '',
    items: d.items.map((i) => ({ productId: i.productId, qty: i.qty, unitPriceOmr: i.unitPriceOmr, unitCostOmr: costs.get(i.productId) })),
    createdAt: stamp(atMs),
  };
  S.sales.push(sale);
  for (const i of sale.items) addMovement(S, atMs, { productId: i.productId, qty: -i.qty, kind: 'sale', saleId: sale.id, unitCostOmr: i.unitCostOmr });
  return sale;
}

function doAdjust(S, atMs, pid, qty, note) {
  const p = S.products.find((x) => x.id === pid && !x.archived);
  if (!p) throw notFound('Product not found');
  const have = onHand(S, pid);
  if (have + qty < 0) throw conflict(`Not enough stock for ${p.name} (${have})`, 'insufficient_stock');
  addMovement(S, atMs, { productId: pid, qty, kind: 'adjust', unitCostOmr: p.avgCostOmr, note });
}

export function seedState(nowMs) {
  const S = emptyState(nowMs);
  const rand = rng(7);
  const at = (daysAgo, hour = 10) => {
    const d = localDate(nowMs - daysAgo * DAY);
    const ms = Date.parse(d + 'T00:00:00Z') - CONFIG.tzOffsetHours * HOUR + hour * HOUR + Math.floor(rand() * 50) * 60_000;
    return Math.min(ms, nowMs - 60_000);
  };

  // Opening stock, four months back.
  const bySku = {};
  for (const [sku, name, type, category, color, size, weightKg, costUsd, priceOmr, reorderLevel, openingQty, weight] of CATALOG) {
    const p = doCreateProduct(S, at(120, 9), {
      sku, name, type, category, color, size, weightKg, supplier: type === 'gear' ? SUPPLIER_A : SUPPLIER_B,
      costUsd, priceOmr, reorderLevel, notes: '', openingQty, openingCost: r3(costUsd * CONFIG.usdToOmr * 1.22),
    });
    bySku[sku] = { p, weight };
  }

  // Shipments, created at their order date; received ones are received on the day in the timeline below.
  const events = [];
  for (const [ordered, status, when, supplier, containerNo, freightOmr, customsOmr, otherOmr, lines] of SHIPMENTS) {
    const orderDate = localDate(nowMs - ordered * DAY);
    const s = {
      id: nextId(S, 'shipments'), ref: nextRef(S, S.shipments, 'PO', 3, orderDate.slice(0, 4)), supplier,
      status: status === 'received' ? 'arrived' : status, orderDate,
      eta: status === 'received' ? localDate(nowMs - (when + 2) * DAY) : localDate(nowMs + when * DAY),
      containerNo, usdToOmr: CONFIG.usdToOmr, freightOmr, customsOmr, otherOmr, notes: '', receivedAt: null,
      items: lines.map(([sku, qty]) => ({ productId: bySku[sku].p.id, qty, unitCostUsd: bySku[sku].p.costUsd })),
      createdAt: stamp(at(ordered, 11)),
    };
    S.shipments.push(s);
    if (status === 'received') events.push({ day: when, hour: 9, run: (ms) => doReceive(S, ms, s.id) });
  }

  // Sales over the last ~110 days, busier on weekends and lately; a few wholesale orders.
  const products = Object.values(bySku);
  const pick = (type) => {
    const pool = products.filter((x) => !type || x.p.type === type);
    let r = rand() * pool.reduce((a, x) => a + x.weight, 0);
    for (const x of pool) { r -= x.weight; if (r <= 0) return x.p; }
    return pool[0].p;
  };
  for (let back = 110; back >= 0; back--) {
    const dow = new Date(nowMs - back * DAY + CONFIG.tzOffsetHours * HOUR).getUTCDay();
    const busy = (dow === 4 || dow === 5 ? 1.6 : 1) * (back < 30 ? 1.25 : 1);
    const n = Math.floor(rand() * 2.4 * busy + (back <= 3 ? 1 : 0));
    for (let k = 0; k < n; k++) {
      events.push({ day: back, hour: 10 + Math.floor(rand() * 10), run: (ms) => {
        const wholesale = rand() < 0.07;
        const country = wholesale ? (rand() < 0.5 ? 'OM' : 'AE') : rand() < 0.78 ? 'OM' : ['AE', 'SA', 'QA', 'BH', 'KW'][Math.floor(rand() * 5)];
        const channel = wholesale ? 'wholesale' : country !== 'OM' ? (rand() < 0.5 ? 'instagram' : 'whatsapp') : ['store', 'store', 'store', 'instagram', 'whatsapp', 'website'][Math.floor(rand() * 6)];
        const lines = new Map();
        const count = wholesale ? 2 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 2.6);
        for (let i = 0; i < count; i++) {
          const p = pick(wholesale ? 'accessory' : rand() < 0.55 ? 'gear' : 'accessory');
          const q = wholesale ? 6 + Math.floor(rand() * 10) : p.type === 'gear' ? 1 + (rand() < 0.2 ? 1 : 0) : 1 + Math.floor(rand() * 3);
          lines.set(p.id, (lines.get(p.id) || 0) + q);
        }
        const items = [...lines].filter(([pid, q]) => onHand(S, pid) >= q)
          .map(([pid, qty]) => {
            const p = S.products.find((x) => x.id === pid);
            return { productId: pid, qty, unitPriceOmr: wholesale ? r3(p.priceOmr * 0.82) : p.priceOmr };
          });
        if (!items.length) return;
        const subtotal = items.reduce((a, i) => a + i.qty * i.unitPriceOmr, 0);
        const cities = CITIES[country] || ['—'];
        doCreateSale(S, ms, {
          date: localDate(ms),
          customerName: wholesale ? TRADE[Math.floor(rand() * TRADE.length)] : channel === 'store' && rand() < 0.45 ? '' : `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`,
          country, city: cities[Math.floor(rand() * cities.length)], channel,
          discountOmr: !wholesale && subtotal > 30 && rand() < 0.25 ? r3(Math.round(subtotal * 0.05)) : 0,
          deliveryOmr: channel === 'store' || wholesale ? 0 : country === 'OM' ? 2 : 6,
          notes: '', items,
        });
      } });
    }
  }

  // Stock-count corrections, like the ones the shop makes from the product page.
  const fix = (sku, qty, note) => (ms) => { const id = bySku[sku].p.id; if (onHand(S, id) + qty >= 0) doAdjust(S, ms, id, qty, note); };
  events.push({ day: 70, hour: 17, run: fix('TH-CLR-45', -1, 'Damaged lid on arrival') });
  events.push({ day: 33, hour: 16, run: fix('TH-STK-12', 4, 'Monthly count') });
  events.push({ day: 9, hour: 15, run: fix('TH-DRY-20L', -2, 'Display samples') });

  events.sort((a, b) => b.day - a.day || a.hour - b.hour);
  for (const e of events) e.run(at(e.day, e.hour));
  S.sales.sort((a, b) => a.id - b.id);
  return S;
}

/* ---------- the store ---------- */
export function createStore({ storage = globalThis.localStorage, key = STORAGE_KEY, now = () => Date.now() } = {}) {
  let S = null;
  let lastRaw = null;
  const readRaw = () => { try { return storage ? storage.getItem(key) : null; } catch { return null; } };

  function save() {
    const raw = JSON.stringify(S);
    try { if (storage) { storage.setItem(key, raw); lastRaw = raw; } } catch { /* full or blocked: keep working from memory */ }
  }
  function load() {
    const raw = readRaw();
    if (S && raw === lastRaw) return;
    if (raw) {
      try {
        const d = JSON.parse(raw);
        if (d && d.v === VERSION && Array.isArray(d.products) && Array.isArray(d.movements)) { S = d; lastRaw = raw; return; }
      } catch { /* corrupt: re-seed */ }
    }
    S = seedState(now());
    save();
  }
  function reset() {
    try { storage?.removeItem(key); } catch { /* ignore */ }
    S = null; lastRaw = null;
    load();
  }

  const sessionUser = () => {
    const a = S.session && DEMO_ACCOUNTS.find((x) => x.role === S.session.role);
    return a ? { role: a.role, name: a.name } : null;
  };
  const productById = (id) => S.products.find((p) => p.id === id && !p.archived);

  /* ----- shapes sent to the UI (costs and profit are stripped for roles that may not see them) ----- */
  function productRow(p, user) {
    const out = {
      id: p.id, sku: p.sku, name: p.name, type: p.type, category: p.category, color: p.color, size: p.size,
      weightKg: p.weightKg, supplier: p.supplier, priceOmr: p.priceOmr, reorderLevel: p.reorderLevel, notes: p.notes,
      onHand: onHand(S, p.id), incoming: incoming(S, p.id),
    };
    if (can(user, 'costs.read')) { out.costUsd = p.costUsd; out.avgCostOmr = p.avgCostOmr; }
    return out;
  }
  const typeOrder = (p) => (p.type === 'gear' ? 0 : 1);
  function listProducts(user, { q = '', type = '', low = false } = {}) {
    const needle = q.trim().toLowerCase();
    return S.products
      .filter((p) => !p.archived && (!type || p.type === type)
        && (!needle || [p.name, p.sku, p.color, p.category, p.supplier].some((f) => String(f).toLowerCase().includes(needle))))
      .sort((a, b) => typeOrder(a) - typeOrder(b) || a.name.localeCompare(b.name))
      .map((p) => productRow(p, user))
      .filter((p) => !low || p.onHand <= p.reorderLevel);
  }

  function shipmentTotals(s) {
    const units = s.items.reduce((a, i) => a + i.qty, 0);
    const fobUsd = s.items.reduce((a, i) => a + i.qty * i.unitCostUsd, 0);
    const extras = s.freightOmr + s.customsOmr + s.otherOmr;
    return { units, fobUsd, fobOmr: fobUsd * s.usdToOmr, extras, landedOmr: fobUsd * s.usdToOmr + extras };
  }
  function shipmentRow(s) {
    const { items, ...rest } = s;
    return { ...rest, ...shipmentTotals(s), lines: items.length };
  }
  function shipmentDetail(s) {
    const landed = landedUnitCosts(s.items, s.usdToOmr, s.freightOmr + s.customsOmr + s.otherOmr);
    return {
      shipment: shipmentRow(s),
      items: s.items.map((i, idx) => {
        const p = S.products.find((x) => x.id === i.productId);
        return { ...i, sku: p.sku, name: p.name, type: p.type, category: p.category, landedUnitOmr: landed[idx] };
      }),
    };
  }

  function saleSums(s) {
    return {
      units: s.items.reduce((a, i) => a + i.qty, 0),
      subtotal: s.items.reduce((a, i) => a + i.qty * i.unitPriceOmr, 0),
      cost: s.items.reduce((a, i) => a + i.qty * i.unitCostOmr, 0),
    };
  }
  function saleRow(s, user) {
    const sums = saleSums(s);
    const out = {
      id: s.id, ref: s.ref, date: s.date, customerName: s.customerName, customerPhone: s.customerPhone, country: s.country,
      city: s.city, channel: s.channel, discountOmr: s.discountOmr, deliveryOmr: s.deliveryOmr, notes: s.notes,
      units: sums.units, subtotal: sums.subtotal, total: saleTotal({ ...s, ...sums }),
    };
    if (can(user, 'profit.read')) out.profit = saleProfit({ ...s, ...sums });
    return out;
  }
  const sortedSales = () => [...S.sales].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id));
  const sortedShipments = () => [...S.shipments].sort((a, b) => Number(!OPEN(a)) - Number(!OPEN(b))
    || (a.orderDate < b.orderDate ? 1 : a.orderDate > b.orderDate ? -1 : b.id - a.id));

  /* ----- input readers ----- */
  function readProduct(body, existing) {
    const type = body.type ?? existing?.type;
    if (type !== 'gear' && type !== 'accessory') throw bad('Choose a type');
    const category = text(body.category ?? existing?.category, 30);
    const cats = type === 'gear' ? GEAR_CATEGORIES : ACCESSORY_CATEGORIES;
    if (!cats.includes(category)) throw bad('Choose a category');
    return {
      sku: reqText(body.sku ?? existing?.sku, 'SKU', 24).toUpperCase().replace(/\s+/g, '-'),
      name: reqText(body.name ?? existing?.name, 'Name', 80),
      type, category,
      color: text(body.color ?? existing?.color, 30),
      size: type === 'gear' ? text(body.size ?? existing?.size, 40) : '',
      weightKg: type === 'gear' ? num(body.weightKg ?? existing?.weightKg, 'Weight', { optional: true, max: 1000 }) : null,
      supplier: text(body.supplier ?? existing?.supplier, 80),
      costUsd: r3(num(body.costUsd ?? existing?.costUsd, 'Factory price', { max: 1e6 })),
      priceOmr: r3(num(body.priceOmr ?? existing?.priceOmr, 'Selling price', { max: 1e6 })),
      reorderLevel: num(body.reorderLevel ?? existing?.reorderLevel, 'Reorder level', { int: true, max: 1e6 }),
      notes: text(body.notes ?? existing?.notes, 500),
    };
  }
  function readShipmentCosts(body, existing) {
    const rate = body.usdToOmr === '' || body.usdToOmr == null ? (existing?.usdToOmr ?? CONFIG.usdToOmr) : num(body.usdToOmr, 'USD → OMR rate', { min: 0.0001, max: 100 });
    return {
      usdToOmr: rate,
      freightOmr: r3(num(body.freightOmr ?? existing?.freightOmr, 'Freight', { max: 1e6 })),
      customsOmr: r3(num(body.customsOmr ?? existing?.customsOmr, 'Customs & duty', { max: 1e6 })),
      otherOmr: r3(num(body.otherOmr ?? existing?.otherOmr, 'Clearing & other', { max: 1e6 })),
    };
  }
  function readItems(list, priceKey, label) {
    if (!Array.isArray(list)) throw bad('Add at least one item');
    const items = list.filter((i) => i && i.productId).map((i) => {
      const pid = Number(i.productId);
      if (!productById(pid)) throw bad('Pick a product on every line');
      return {
        productId: pid,
        qty: num(i.qty, 'Quantity', { min: 1, int: true, max: 100000 }),
        [priceKey]: r3(num(i[priceKey], label, { max: 1e6 })),
      };
    });
    if (!items.length) throw bad('Add at least one item');
    return items;
  }

  /* ----- routes ----- */
  const routes = [];
  const route = (method, pattern, perm, handler) => {
    const re = new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>\\d+)') + '$');
    routes.push({ method, re, perm, handler });
  };

  route('GET', '/demo', null, () => ({ accounts: DEMO_ACCOUNTS }));
  route('POST', '/login', null, ({ body }) => {
    if (!ROLE_PERMS[body?.role]) throw bad('Choose a role');
    S.session = { role: body.role, at: stamp(now()) };
    return me();
  });
  route('POST', '/logout', null, () => { S.session = null; return { ok: true }; });
  route('GET', '/me', 'auth', () => me());
  function me() {
    const u = sessionUser();
    return { user: { ...u, perms: ROLE_PERMS[u.role] }, config: CONFIG };
  }

  /* dashboard */
  route('GET', '/dashboard', 'auth', ({ user }) => {
    const nowMs = now();
    const today = localDate(nowMs);
    const monthStart = today.slice(0, 8) + '01';
    const yearStart = today.slice(0, 5) + '01-01';
    const all = listProducts(user);
    const out = {
      gearUnits: all.filter((p) => p.type === 'gear').reduce((a, p) => a + Math.max(0, p.onHand), 0),
      accessoryUnits: all.filter((p) => p.type === 'accessory').reduce((a, p) => a + Math.max(0, p.onHand), 0),
      incomingUnits: all.reduce((a, p) => a + p.incoming, 0),
      lowStock: all.filter((p) => p.onHand <= p.reorderLevel).sort((a, b) => a.onHand - a.reorderLevel - (b.onHand - b.reorderLevel)),
      productCount: all.length,
    };
    if (can(user, 'costs.read')) {
      out.stockValue = S.products.filter((p) => !p.archived).reduce((a, p) => a + Math.max(0, onHand(S, p.id)) * p.avgCostOmr, 0);
    }
    if (can(user, 'shipments.read')) out.openShipments = sortedShipments().filter(OPEN).map(shipmentRow);
    if (can(user, 'sales.read')) {
      const yearSales = sortedSales().filter((s) => s.date >= yearStart);
      const month = yearSales.filter((s) => s.date >= monthStart).map((s) => ({ ...s, ...saleSums(s) }));
      out.monthRevenue = month.reduce((a, s) => a + s.subtotal - s.discountOmr, 0);
      out.monthSalesCount = month.length;
      if (can(user, 'profit.read')) out.monthProfit = month.reduce((a, s) => a + saleProfit(s), 0);
      out.recentSales = yearSales.slice(0, 6).map((s) => saleRow(s, user));
      const byCountry = new Map();
      for (const s of yearSales) {
        const sums = saleSums(s);
        byCountry.set(s.country, (byCountry.get(s.country) || 0) + sums.subtotal - s.discountOmr);
      }
      out.salesByCountry = [...byCountry.entries()].sort((a, b) => b[1] - a[1]);
    }
    return out;
  });

  /* products */
  route('GET', '/products', 'products.read', ({ user, query }) =>
    listProducts(user, { q: query.get('q') || '', type: query.get('type') || '', low: query.get('low') === '1' }));

  route('GET', '/products/:id', 'products.read', ({ user, params }) => {
    const p = productById(Number(params.id));
    if (!p) throw notFound('Product not found');
    const showCost = can(user, 'costs.read');
    const movements = S.movements.filter((m) => m.productId === p.id)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : b.id - a.id))
      .map((m) => ({
        id: m.id, qty: m.qty, kind: m.kind, note: m.note, createdAt: m.createdAt,
        unitCostOmr: showCost ? m.unitCostOmr : undefined,
        shipmentId: can(user, 'shipments.read') ? m.shipmentId : null,
        shipmentRef: m.shipmentId ? S.shipments.find((s) => s.id === m.shipmentId)?.ref : null,
        saleId: can(user, 'sales.read') ? m.saleId : null,
        saleRef: m.saleId ? S.sales.find((s) => s.id === m.saleId)?.ref : null,
      }));
    return { product: productRow(p, user), movements };
  });

  route('POST', '/products', 'products.write', ({ body }) => {
    const d = readProduct(body || {});
    const openingQty = num(body.openingQty, 'Opening stock', { int: true, max: 1e6 });
    const openingCost = num(body.openingCost, 'Opening cost', { optional: true, max: 1e6 });
    const p = doCreateProduct(S, now(), { ...d, openingQty, openingCost });
    return { status: 201, body: { id: p.id } };
  });

  route('PATCH', '/products/:id', 'products.write', ({ params, body }) => {
    const p = productById(Number(params.id));
    if (!p) throw notFound('Product not found');
    const d = readProduct(body || {}, p);
    if (S.products.some((x) => x.id !== p.id && !x.archived && x.sku.toUpperCase() === d.sku)) throw conflict('Another product already uses this SKU', 'sku_taken');
    const avg = num(body.avgCostOmr, 'Landed cost', { optional: true, max: 1e6 });
    Object.assign(p, d, avg != null ? { avgCostOmr: r6(avg) } : {});
    return { id: p.id };
  });

  route('DELETE', '/products/:id', 'products.write', ({ params }) => {
    const p = productById(Number(params.id));
    if (!p) throw notFound('Product not found');
    p.archived = true; // history and old invoices keep pointing at it
    return { ok: true };
  });

  route('POST', '/products/:id/adjust', 'stock.adjust', ({ user, params, body }) => {
    const qty = num(body?.qty, 'Change', { min: -1e6, int: true, max: 1e6 });
    if (qty === 0) throw bad('Enter a change other than 0');
    doAdjust(S, now(), Number(params.id), qty, text(body?.note, 120));
    return productRow(productById(Number(params.id)), user);
  });

  route('GET', '/export/products', 'export', ({ user }) => {
    const rows = listProducts(user);
    const head = ['sku', 'name', 'type', 'category', 'color', 'on_hand', 'incoming', 'reorder_level', 'factory_usd', 'landed_cost_omr', 'price_omr'];
    const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const lines = rows.map((p) => [p.sku, p.name, p.type, p.category, p.color, p.onHand, p.incoming, p.reorderLevel,
      (p.costUsd ?? 0).toFixed(2), (p.avgCostOmr ?? 0).toFixed(3), p.priceOmr.toFixed(3)].map(cell).join(','));
    return { csv: [head.join(','), ...lines].join('\n'), filename: `products-${localDate(now())}.csv` };
  });

  /* shipments */
  route('GET', '/shipments', 'shipments.read', () => sortedShipments().map(shipmentRow));

  route('GET', '/shipments/:id', 'shipments.read', ({ params }) => {
    const s = S.shipments.find((x) => x.id === Number(params.id));
    if (!s) throw notFound('Shipment not found');
    return shipmentDetail(s);
  });

  route('GET', '/shipments/defaults', 'shipments.write', () => ({
    supplier: [...S.shipments].sort((a, b) => b.id - a.id)[0]?.supplier || '',
    orderDate: localDate(now()), usdToOmr: CONFIG.usdToOmr,
  }));

  route('POST', '/shipments', 'shipments.write', ({ body }) => {
    const b = body || {};
    const orderDate = date(b.orderDate, 'Order date');
    const items = readItems(b.items, 'unitCostUsd', 'Unit price');
    let ref = text(b.ref, 30).toUpperCase();
    if (ref && S.shipments.some((s) => s.ref === ref)) throw conflict(`Reference ${ref} is already used`);
    if (!ref) ref = nextRef(S, S.shipments, 'PO', 3, localDate(now()).slice(0, 4));
    const s = {
      id: nextId(S, 'shipments'), ref, supplier: reqText(b.supplier, 'Supplier', 80), status: 'ordered', orderDate,
      eta: date(b.eta, 'ETA', true), containerNo: text(b.containerNo, 30).toUpperCase(), ...readShipmentCosts(b),
      notes: text(b.notes, 500), receivedAt: null, items, createdAt: stamp(now()),
    };
    S.shipments.push(s);
    for (const i of items) { const p = productById(i.productId); if (p) p.costUsd = i.unitCostUsd; } // remember the latest factory price
    return { status: 201, body: { id: s.id } };
  });

  route('PATCH', '/shipments/:id', 'shipments.write', ({ params, body }) => {
    const s = S.shipments.find((x) => x.id === Number(params.id));
    if (!s) throw notFound('Shipment not found');
    const b = body || {};
    s.containerNo = text(b.containerNo ?? s.containerNo, 30).toUpperCase();
    s.notes = text(b.notes ?? s.notes, 500);
    if (s.status !== 'received') { // costs are locked once stock has been received
      const status = b.status ?? s.status;
      if (!SHIPMENT_STATUSES.includes(status) || status === 'received') throw bad('Use "Receive into stock" to mark it received');
      Object.assign(s, { status, eta: b.eta !== undefined ? date(b.eta, 'ETA', true) : s.eta }, readShipmentCosts(b, s));
    }
    return shipmentDetail(s);
  });

  route('POST', '/shipments/:id/receive', 'shipments.receive', ({ params }) => shipmentDetail(doReceive(S, now(), Number(params.id))));

  route('DELETE', '/shipments/:id', 'shipments.write', ({ params }) => {
    const s = S.shipments.find((x) => x.id === Number(params.id));
    if (!s) throw notFound('Shipment not found');
    if (s.status === 'received') throw conflict('Received shipments cannot be deleted');
    S.shipments = S.shipments.filter((x) => x.id !== s.id);
    return { ok: true };
  });

  /* line pickers */
  route('GET', '/picker', 'auth', ({ user }) => {
    if (!can(user, 'sales.write') && !can(user, 'shipments.write')) throw forbidden();
    return listProducts(user).map((p) => ({ id: p.id, sku: p.sku, name: p.name, type: p.type, onHand: p.onHand, priceOmr: p.priceOmr, costUsd: p.costUsd }));
  });

  /* sales */
  route('GET', '/sales', 'sales.read', ({ user, query }) => {
    const country = query.get('country');
    return sortedSales().filter((s) => !country || s.country === country).map((s) => saleRow(s, user));
  });

  route('GET', '/sales/:id', 'sales.read', ({ user, params }) => {
    const s = S.sales.find((x) => x.id === Number(params.id));
    if (!s) throw notFound('Sale not found');
    return {
      sale: saleRow(s, user),
      items: s.items.map((i) => {
        const p = S.products.find((x) => x.id === i.productId);
        return { productId: i.productId, sku: p.sku, name: p.name, archived: p.archived, qty: i.qty, unitPriceOmr: i.unitPriceOmr };
      }),
    };
  });

  route('POST', '/sales', 'sales.write', ({ body }) => {
    const b = body || {};
    if (!COUNTRIES.includes(b.country)) throw bad('Choose a country');
    if (!CHANNELS.includes(b.channel)) throw bad('Choose a channel');
    const sale = doCreateSale(S, now(), {
      date: date(b.date, 'Date'),
      customerName: text(b.customerName, 80), customerPhone: text(b.customerPhone, 30), country: b.country,
      city: text(b.city, 60), channel: b.channel,
      discountOmr: r3(num(b.discountOmr, 'Discount', { max: 1e6 })), deliveryOmr: r3(num(b.deliveryOmr, 'Delivery charge', { max: 1e6 })),
      notes: text(b.notes, 500), items: readItems(b.items, 'unitPriceOmr', 'Unit price'),
    });
    return { status: 201, body: { id: sale.id } };
  });

  route('DELETE', '/sales/:id', 'sales.delete', ({ params }) => {
    const id = Number(params.id);
    if (!S.sales.some((s) => s.id === id)) throw notFound('Sale not found');
    S.movements = S.movements.filter((m) => m.saleId !== id); // the items go back into stock
    S.sales = S.sales.filter((s) => s.id !== id);
    return { ok: true };
  });

  /* ----- request pipeline ----- */
  const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  function dispatch(method, path, body) {
    load();
    const url = new URL(path, 'http://warehouse.local');
    const match = routes.map((r) => ({ r, m: r.method === method && r.re.exec(url.pathname) })).find((x) => x.m);
    if (!match) throw notFound('Unknown endpoint');
    const { r, m } = match;
    const user = sessionUser();
    if (r.perm) {
      if (!user) throw new HttpError(401, 'Please sign in', 'unauthenticated');
      if (r.perm !== 'auth' && !can(user, r.perm)) throw forbidden();
    }
    const ctx = { user, body: method === 'GET' ? undefined : clone(body), params: m.groups ?? {}, query: url.searchParams };
    if (method === 'GET') return wrap(r.handler(ctx));
    const snapshot = JSON.stringify(S); // writes are all-or-nothing
    try {
      const result = wrap(r.handler(ctx));
      save();
      return result;
    } catch (err) {
      S = JSON.parse(snapshot);
      throw err;
    }
  }
  const wrap = (res) => (res && typeof res === 'object' && 'status' in res && 'body' in res
    ? { status: res.status, data: clone(res.body) } : { status: 200, data: clone(res) });

  function handle(method, path, body) {
    try {
      return dispatch(String(method).toUpperCase(), path, body);
    } catch (err) {
      if (err instanceof HttpError) return { status: err.status, data: { error: err.message, code: err.code } };
      console.error(err);
      return { status: 500, data: { error: 'Something went wrong' } };
    }
  }

  return { handle, reset, _state: () => { load(); return S; } };
}
