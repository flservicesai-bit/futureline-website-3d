/*
 * In-browser "server" for the Wadi Drive Car Rental demo.
 *
 * A port of the real system's server actions and queries (rentals, cars, customers, money,
 * tours & guides, alerts, team access) to a plain ES module. The data lives in one versioned
 * localStorage key instead of SQLite; every write is checked against the signed-in person's
 * section access, exactly as the real app checks it on the page and again on the action.
 * Passcode sign-in is replaced by one click per person.
 */
import { addDays, daysBetween, minutesBetween, nowParts, rentalDays, todayStr } from './lib.js';

export const STORAGE_KEY = 'wadi-drive-demo:v1';
const VERSION = 1;
export const SECTIONS = ['rentals', 'cars', 'customers', 'money', 'guides'];
export const SECTION_LABEL = { rentals: 'Rentals', cars: 'Cars', customers: 'Customers', money: 'Money', guides: 'Tours' };

let S = null;
let lastRaw = null;

/* ---------- persistence ---------- */
function save() {
  const rawStr = JSON.stringify(S);
  try { localStorage.setItem(STORAGE_KEY, rawStr); lastRaw = rawStr; } catch { /* keep working from memory */ }
}
export function load() {
  let rawStr = null;
  try { rawStr = localStorage.getItem(STORAGE_KEY); } catch { /* blocked */ }
  if (S && rawStr === lastRaw) return S;
  if (rawStr) {
    try {
      const d = JSON.parse(rawStr);
      if (d && d.v === VERSION && Array.isArray(d.rentals)) { S = d; lastRaw = rawStr; return S; }
    } catch { /* corrupt: re-seed */ }
  }
  S = seed();
  save();
  return S;
}
export function reset() {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  S = null; lastRaw = null;
  load();
}
export const db = () => S || load();
/** Another tab wrote: drop the in-memory copy and read storage again. */
export function reload() { S = null; lastRaw = null; load(); }
const nextId = (list) => list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
const stamp = () => new Date().toISOString();

/* ---------- seed: an invented company, invented people, relative to today ---------- */
function prng(seedN) {
  let a = seedN >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function seed() {
  const T = todayStr();
  const d = (n) => addDays(T, n);
  const rnd = prng(20261204);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const between = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const R = (r) => Math.round(r * 1000);

  const users = [
    { id: 1, name: 'Faisal Al-Amri', role: 'owner', active: true, perms: { rentals: true, cars: true, customers: true, money: true, guides: true } },
    { id: 2, name: 'Maryam Al-Kindi', role: 'staff', active: true, perms: { rentals: true, cars: true, customers: true, money: false, guides: false } },
    { id: 3, name: 'Sami Al-Habsi', role: 'staff', active: true, perms: { rentals: false, cars: false, customers: false, money: true, guides: true } },
  ];

  const cars = [
    { make: 'Toyota', model: 'Land Cruiser', year: 2023, color: 'Pearl white', plate: '4821 AR', rate: 45, odo: 38420 },
    { make: 'Toyota', model: 'Prado', year: 2022, color: 'Silver', plate: '7310 MB', rate: 32, odo: 59210 },
    { make: 'Nissan', model: 'Patrol', year: 2023, color: 'Black', plate: '1956 RS', rate: 42, odo: 27150 },
    { make: 'Mitsubishi', model: 'Pajero', year: 2021, color: 'Bronze', plate: '6602 HT', rate: 22, odo: 88730 },
    { make: 'Toyota', model: 'Fortuner', year: 2022, color: 'Grey', plate: '3349 DW', rate: 25, odo: 64090 },
    { make: 'Hyundai', model: 'Tucson', year: 2023, color: 'Blue', plate: '8074 NA', rate: 18, odo: 31480 },
    { make: 'Kia', model: 'Sportage', year: 2022, color: 'White', plate: '5128 YB', rate: 17, odo: 45320 },
    { make: 'Toyota', model: 'Corolla', year: 2023, color: 'Red', plate: '2265 QL', rate: 12, odo: 22860 },
    { make: 'Nissan', model: 'Sunny', year: 2022, color: 'White', plate: '9417 MS', rate: 9.5, odo: 51270 },
    { make: 'Toyota', model: 'Hilux', year: 2021, color: 'White', plate: '4783 BK', rate: 20, odo: 97340 },
    { make: 'Jeep', model: 'Wrangler', year: 2023, color: 'Sand', plate: '6031 WD', rate: 38, odo: 19880 },
  ].map((c, i) => ({
    id: i + 1, plate: c.plate, make: c.make, model: c.model, year: c.year, color: c.color,
    odometer: c.odo, dailyRate: R(c.rate), status: i === 9 ? 'maintenance' : 'active',
    registrationExpiry: i === 9 ? d(-4) : d(between(60, 300)),
    insuranceExpiry: i === 6 ? d(18) : d(between(45, 330)),
    notes: i === 0 ? 'Premium 4x4. Off-road kit in the boot.' : i === 9 ? 'In the workshop for a clutch replacement.' : '',
    createdAt: stamp(),
  }));

  const people = [
    ['Ahmed Al-Rashdi', 'Muscat, Al Khuwair'], ['Lena Hoffmann', 'Hotel guest, Qurum'], ['Rahul Menon', 'Ruwi'],
    ['Huda Al-Siyabi', 'Seeb'], ['Daniel Okafor', 'Al Mouj'], ['Fatma Al-Balushi', 'Bawshar'],
    ['Marco Rossi', 'Hotel guest, Shatti'], ['Yousef Al-Shukaili', 'Nizwa'], ['Priya Nair', 'Al Ghubra'],
    ['Omar Al-Farsi', 'Sohar'], ['Sophie Laurent', 'Hotel guest, Bandar Jissah'], ['Khalfan Al-Saadi', 'Barka'],
  ];
  const customers = people.map(([name, address], i) => ({
    id: i + 1, name, phone: `+968 9100 ${String(1101 + i * 37).padStart(4, '0')}`,
    licenseNumber: `DL-${String(40213 + i * 791)}`, licenseExpiry: i === 5 ? d(9) : d(between(120, 900)),
    nationalId: `ID-${String(70000 + i * 4137)}`, address,
    notes: i === 10 ? 'Returned a car with smoke damage — no further rentals.' : '',
    flagged: i === 10, createdAt: stamp(),
  }));

  const rentals = [];
  const payments = [];
  let pid = 1;
  const pay = (rentalId, amount, date, type = 'rent', method = 'cash', note = '') =>
    payments.push({ id: pid++, rentalId, amount, date, method, type, note, createdAt: stamp() });
  const okCustomers = customers.filter((c) => !c.flagged).map((c) => c.id);

  // History: each in-service car walks forward from ~5 months ago, trip after trip.
  const histEnd = { 1: -7, 2: -5, 3: -2, 6: -3, 8: -4, 9: -2, 11: -3, 10: -6 };
  const odo = Object.fromEntries(cars.map((c) => [c.id, c.odometer - between(3000, 6000)]));
  for (const car of cars) {
    let day = -150 + between(0, 6);
    const stop = histEnd[car.id] ?? -1;
    while (true) {
      const len = between(2, 6);
      if (day + len > stop) break;
      const id = rentals.length + 1;
      const start = d(day), end = d(day + len);
      const total = len * car.dailyRate;
      const dep = car.dailyRate >= R(30) ? R(100) : R(50);
      const out = odo[car.id], back = out + len * between(80, 240);
      odo[car.id] = back;
      rentals.push({
        id, carId: car.id, customerId: pick(okCustomers), startDate: start, startTime: pick(['08:30', '09:00', '10:00', '11:30', '14:00', '16:00']),
        expectedReturnDate: end, expectedReturnTime: pick(['09:00', '10:00', '12:00', '17:00', '18:30']),
        actualReturnDate: end, actualReturnTime: pick(['09:20', '10:05', '12:40', '16:50', '18:10']),
        handedOverDate: start, handedOverTime: null, dailyRate: car.dailyRate, agreedTotal: total,
        depositAmount: dep, depositRefunded: dep, odometerOut: out, odometerIn: back, fuelOut: 'full', fuelIn: pick(['full', 'full', '3/4']),
        conditionOutNotes: '', conditionInNotes: '', status: 'returned', createdAt: start + 'T07:00:00.000Z',
      });
      const r = rentals[rentals.length - 1];
      r.handedOverTime = r.startTime;
      const method = pick(['cash', 'cash', 'card', 'transfer', 'mobile']);
      pay(id, dep, start, 'deposit', method);
      if (rnd() < 0.7) pay(id, total, start, 'rent', method);
      else { const half = Math.round(total / 2); pay(id, half, start, 'rent', method); pay(id, total - half, end, 'rent', pick(['cash', 'card'])); }
      pay(id, dep, end, 'deposit_refund', 'cash');
      day += len + between(6, 16);
    }
  }
  // Two finished trips still carry a balance — they show up under "Who owes money".
  const lateHist = rentals.filter((r) => r.expectedReturnDate >= d(-40)).slice(-6);
  for (const r of [lateHist[1], lateHist[4]].filter(Boolean)) {
    const rentPays = payments.filter((p) => p.rentalId === r.id && p.type === 'rent');
    const last = rentPays[rentPays.length - 1];
    if (last) last.amount = Math.max(R(5), last.amount - R(r.dailyRate >= R(30) ? 40 : 15));
  }

  // Live rentals and upcoming bookings.
  const live = [
    { carId: 1, customerId: 1, s: -5, st: '10:00', e: -2, et: '10:00', status: 'active', paid: 'partial', dep: 100, fuel: 'full', note: 'Small scratch on rear bumper (noted).' },
    { carId: 2, customerId: 5, s: -3, st: '09:30', e: 0, et: '18:00', status: 'active', paid: 'full', dep: 100, fuel: 'full', note: '' },
    { carId: 6, customerId: 6, s: -1, st: '11:00', e: 4, et: '11:00', status: 'active', paid: 'full', dep: 50, fuel: '3/4', note: '' },
    { carId: 8, customerId: 3, s: -2, st: '15:00', e: 5, et: '15:00', status: 'active', paid: 'later', dep: 50, fuel: 'full', note: '' },
    { carId: 3, customerId: 7, s: 1, st: '10:00', e: 4, et: '10:00', status: 'booked', paid: 'none', dep: 100, fuel: '', note: '' },
    { carId: 9, customerId: 9, s: 3, st: '09:00', e: 10, et: '09:00', status: 'booked', paid: 'none', dep: 0, fuel: '', note: '' },
    { carId: 1, customerId: 12, s: 6, st: '12:00', e: 9, et: '12:00', status: 'booked', paid: 'none', dep: 0, fuel: '', note: '' },
  ];
  for (const x of live) {
    const car = cars.find((c) => c.id === x.carId);
    const id = rentals.length + 1;
    const len = rentalDays(d(x.s), d(x.e));
    const total = len * car.dailyRate;
    const active = x.status === 'active';
    const out = active ? odo[car.id] : null;
    rentals.push({
      id, carId: car.id, customerId: x.customerId, startDate: d(x.s), startTime: x.st, expectedReturnDate: d(x.e), expectedReturnTime: x.et,
      actualReturnDate: null, actualReturnTime: null, handedOverDate: active ? d(x.s) : null, handedOverTime: active ? x.st : null,
      dailyRate: car.dailyRate, agreedTotal: total, depositAmount: R(x.dep), depositRefunded: 0,
      odometerOut: out, odometerIn: null, fuelOut: x.fuel || null, fuelIn: null, conditionOutNotes: x.note, conditionInNotes: '',
      status: x.status, createdAt: d(Math.min(x.s, -1)) + 'T07:00:00.000Z',
    });
    const paidOn = d(Math.min(x.s, 0));
    if (x.dep) pay(id, R(x.dep), paidOn, 'deposit', 'cash');
    if (x.paid === 'full') pay(id, total, paidOn, 'rent', 'card');
    if (x.paid === 'partial') pay(id, Math.round(total / 2), paidOn, 'rent', 'cash');
  }
  for (const c of cars) c.odometer = Math.max(c.odometer, odo[c.id]);

  const guides = [
    { id: 1, name: 'Nasser Al-Mahrouqi', phone: '+968 9200 4410', licenseNumber: 'TG-1187', notes: 'Mountain routes, English and German.', active: true },
    { id: 2, name: 'Said Al-Hinai', phone: '+968 9200 7752', licenseNumber: 'TG-2043', notes: 'Desert camps and wadis.', active: true },
  ];
  const tours = [
    { id: 1, guideId: 1, carId: 5, customerName: 'Lindqvist group', startDate: d(-20), endDate: d(-18), destination: 'Jebel Shams', carFee: R(75), tourFee: R(60), otherFee: R(15), otherNote: 'Fuel and park fees', collected: R(150), status: 'done' },
    { id: 2, guideId: 2, carId: 11, customerName: 'Weber family', startDate: d(-1), endDate: d(1), destination: 'Wahiba Sands', carFee: R(90), tourFee: R(80), otherFee: R(30), otherNote: 'Desert camp, one night', collected: R(200), status: 'planned' },
    { id: 3, guideId: 1, carId: null, customerName: 'Tanaka & friends', startDate: d(5), endDate: d(5), destination: 'Muscat old town (walking)', carFee: 0, tourFee: R(40), otherFee: 0, otherNote: '', collected: R(40), status: 'planned' },
    { id: 4, guideId: 2, carId: 4, customerName: 'Dubois couple', startDate: d(8), endDate: d(10), destination: 'Jebel Akhdar', carFee: R(66), tourFee: R(90), otherFee: R(20), otherNote: 'Guesthouse deposit', collected: R(176), status: 'planned' },
  ].map((t) => ({ ...t, createdAt: stamp() }));
  const payouts = [{ id: 1, guideId: 1, tourId: 1, amount: R(30), date: d(-17), method: 'cash', note: 'First half', createdAt: stamp() }];

  const maintenance = [];
  let mid = 1;
  for (const c of cars) {
    const at = c.odometer - between(2000, 7000);
    const next = c.id === 2 ? c.odometer + 600 : at + 10000;
    maintenance.push({ id: mid++, carId: c.id, date: d(-between(40, 110)), odometer: at, description: 'Oil and filter service', cost: R(between(18, 35)), nextServiceOdometer: next, nextServiceDate: c.id === 11 ? d(10) : null, createdAt: stamp() });
  }
  maintenance.push({ id: mid++, carId: 10, date: d(-2), odometer: cars[9].odometer, description: 'Clutch replacement (in progress)', cost: R(180), nextServiceOdometer: null, nextServiceDate: null, createdAt: stamp() });
  maintenance.push({ id: mid++, carId: 4, date: d(-26), odometer: cars[3].odometer - 900, description: 'Front brake pads', cost: R(42), nextServiceOdometer: null, nextServiceDate: null, createdAt: stamp() });

  const expenses = [];
  let eid = 1;
  for (let m = 5; m >= 0; m--) {
    const base = -m * 30;
    const inRange = (n) => Math.min(n, 0);
    expenses.push({ id: eid++, carId: null, amount: R(between(55, 90)), date: d(inRange(base - 2)), category: 'fuel', description: 'Fleet fuel card top-up' });
    expenses.push({ id: eid++, carId: pick(cars).id, amount: R(between(20, 60)), date: d(inRange(base - 9)), category: 'other', description: 'Full valet and interior clean' });
    if (m % 2 === 0) expenses.push({ id: eid++, carId: pick(cars).id, amount: R(between(10, 50)), date: d(inRange(base - 14)), category: 'fine', description: 'Speeding fine (passed on to renter)' });
    if (m === 3) expenses.push({ id: eid++, carId: 7, amount: R(210), date: d(base - 5), category: 'insurance', description: 'Comprehensive insurance renewal' });
    if (m === 1) expenses.push({ id: eid++, carId: 3, amount: R(65), date: d(base - 4), category: 'registration', description: 'Registration renewal' });
  }
  expenses.sort((a, b) => b.date.localeCompare(a.date));
  expenses.forEach((e) => { e.createdAt = stamp(); });

  return {
    v: VERSION, seededOn: T, session: null,
    users, cars, customers, rentals, payments, expenses, maintenance, guides, tours, payouts,
    settings: {
      businessName: 'Wadi Drive Car Rental', businessPhone: '+968 2400 0000', businessAddress: 'Al Khuwair, Muscat, Sultanate of Oman',
      contractTerms: '1. The vehicle must be returned on the agreed date and time with the same fuel level.\n2. Late returns are charged at the daily rate per extra day.\n3. Traffic fines during the rental period are the renter\'s responsibility.\n4. The deposit is refunded on return after inspection.\n5. Off-road driving only in vehicles marked 4x4 and only on graded tracks.',
      alertLeadRentalDays: 2, alertLeadDocumentDays: 30, alertLeadServiceDays: 14, alertLeadServiceKm: 1000, alertLeadTourDays: 2, turnaroundGapHours: 3,
    },
  };
}

/* ---------- session & access (owners bypass every check; staff only get what is switched on) ---------- */
export function me() {
  const s = db();
  const u = s.session ? s.users.find((x) => x.id === s.session.userId) : null;
  return u && u.active ? u : null;
}
export const isOwner = () => me()?.role === 'owner';
export const can = (section) => { const u = me(); return !!u && (u.role === 'owner' || !!u.perms[section]); };
const need = (section) => { if (!can(section)) throw new Error('Your account does not have access to this section'); };
const needOwner = () => { if (!isOwner()) throw new Error('Only the owner can do that'); };
export function signIn(userId) {
  const s = db();
  const u = s.users.find((x) => x.id === userId && x.active);
  if (!u) throw new Error('That account is not active');
  s.session = { userId };
  save();
  return u;
}
export function signOut() { db().session = null; save(); }

/* ---------- lookups ---------- */
export const carById = (id) => db().cars.find((c) => c.id === Number(id));
export const customerById = (id) => db().customers.find((c) => c.id === Number(id));
export const guideById = (id) => db().guides.find((g) => g.id === Number(id));
export const tourById = (id) => db().tours.find((t) => t.id === Number(id));
export const settings = () => db().settings;

/* ---------- money & state queries (one source of truth, like lib/queries.ts) ---------- */
export function rentalMoney(r) {
  const ps = db().payments.filter((p) => p.rentalId === r.id);
  const paid = ps.filter((p) => p.type === 'rent' || p.type === 'other').reduce((s, p) => s + p.amount, 0);
  return { paid, balance: r.agreedTotal - paid, depositHeld: r.depositAmount - r.depositRefunded };
}
const join = (r) => ({ ...r, car: carById(r.carId), customer: customerById(r.customerId), ...rentalMoney(r) });
export const rentalsWithJoins = () => [...db().rentals].sort((a, b) => b.id - a.id).map(join);
export function rentalDetail(id) {
  const r = db().rentals.find((x) => x.id === Number(id));
  if (!r) return null;
  const payments = db().payments.filter((p) => p.rentalId === r.id).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return { ...join(r), payments };
}

/** The single definition of late: past the due date, or due today and past the agreed hour. */
export function isOverdue(r, now = nowParts()) {
  if (r.expectedReturnDate < now.date) return true;
  if (r.expectedReturnDate > now.date) return false;
  return !!r.expectedReturnTime && r.expectedReturnTime < now.time;
}

/** A planned tour whose end date has passed closes itself and frees its car. */
export function sweepFinishedTours() {
  const today = todayStr();
  let changed = false;
  for (const t of db().tours) if (t.status === 'planned' && t.endDate < today) { t.status = 'done'; changed = true; }
  if (changed) save();
}

/** Who has each car today. A live rental beats a tour. */
export function fleetOccupancy() {
  sweepFinishedTours();
  const today = todayStr();
  const busy = new Map();
  for (const r of db().rentals) if (r.status === 'active') busy.set(r.carId, { kind: 'rented', rentalId: r.id, label: customerById(r.customerId)?.name ?? '', until: r.expectedReturnDate });
  for (const t of db().tours) {
    if (t.status !== 'planned' || !t.carId || t.startDate > today || t.endDate < today || busy.has(t.carId)) continue;
    busy.set(t.carId, { kind: 'tour', tourId: t.id, label: t.customerName, until: t.endDate });
  }
  return busy;
}

export const turnaroundGapMinutes = () => { const h = Number(settings().turnaroundGapHours); return (Number.isFinite(h) && h >= 0 ? h : 3) * 60; };

/** Do two claims on the same car collide? Same-day turnarounds are fine when the recorded gap allows. */
export function spansCollide(a, b, gap) {
  if (a.start > b.end || a.end < b.start) return false;
  const gapOk = (from, to) => !!from.endTime && !!to.startTime && minutesBetween(from.end, from.endTime, to.start, to.startTime) >= gap;
  if (a.end === b.start && a.start < b.start) return !gapOk(a, b);
  if (b.end === a.start && b.start < a.start) return !gapOk(b, a);
  return true;
}

/** Every future-facing claim on a car (booked/active rentals and planned tours). */
export function busySpans(carId, { excludeRental, excludeTour } = {}) {
  sweepFinishedTours();
  const spans = [];
  for (const r of db().rentals) {
    if (r.carId !== Number(carId) || r.id === excludeRental || (r.status !== 'booked' && r.status !== 'active')) continue;
    spans.push({ start: r.startDate, startTime: r.startTime, end: r.expectedReturnDate, endTime: r.expectedReturnTime, kind: 'rental' });
  }
  for (const t of db().tours) {
    if (t.carId !== Number(carId) || t.id === excludeTour || t.status !== 'planned') continue;
    spans.push({ start: t.startDate, startTime: null, end: t.endDate, endTime: null, kind: 'tour' });
  }
  return spans;
}
export const findClash = (carId, wanted, opts) => busySpans(carId, opts).find((s) => spansCollide(s, wanted, turnaroundGapMinutes())) || null;

/** Tour money: car fee is office revenue, guide fee is owed to the guide, other fees pass through. */
export function tourFinance() {
  sweepFinishedTours();
  const all = db().tours;
  const payouts = db().payouts;
  const live = all.filter((x) => x.status !== 'cancelled');
  const sumIn = (m, f) => live.filter((x) => x.startDate.startsWith(m)).reduce((s, x) => s + f(x), 0);
  return {
    all, live, payouts,
    owedToGuides: live.reduce((s, x) => s + x.tourFee, 0) - payouts.reduce((s, p) => s + p.amount, 0),
    collectedIn: (m) => sumIn(m, (x) => x.collected),
    carFeesIn: (m) => sumIn(m, (x) => x.carFee),
    guideFeesIn: (m) => sumIn(m, (x) => x.tourFee),
    otherFeesIn: (m) => sumIn(m, (x) => x.otherFee),
    payoutsIn: (m) => payouts.filter((p) => p.date.startsWith(m)).reduce((s, p) => s + p.amount, 0),
  };
}
export const guideOwed = (guideId) =>
  db().tours.filter((x) => x.guideId === guideId && x.status !== 'cancelled').reduce((s, x) => s + x.tourFee, 0) -
  db().payouts.filter((p) => p.guideId === guideId).reduce((s, p) => s + p.amount, 0);

/* ---------- alerts: derived facts, not stored rows ---------- */
const SECTION_OF = { registration: 'cars', insurance: 'cars', service: 'cars', license: 'customers', bookingStarting: 'rentals', dueBack: 'rentals', overdue: 'rentals', tourStarting: 'guides', tourEnding: 'guides', guideOwed: 'guides' };
export const ALERT_LABEL = { registration: 'Registration', insurance: 'Insurance', service: 'Service due', license: 'Driving licence', bookingStarting: 'Booking starts', dueBack: 'Due back', overdue: 'Overdue', tourStarting: 'Tour starts', tourEnding: 'Tour ends', guideOwed: 'Owed to guide' };
const SEV = { danger: 0, warning: 1, info: 2 };

export function alerts() {
  sweepFinishedTours();
  const s = db(); const cfg = s.settings;
  const now = nowParts(); const today = now.date;
  const until = (date) => daysBetween(today, date);
  const out = [];
  const describe = (c) => `${c.make} ${c.model}`;
  const cars = s.cars.filter((c) => c.status !== 'retired');

  for (const car of cars) {
    for (const [kind, date] of [['registration', car.registrationExpiry], ['insurance', car.insuranceExpiry]]) {
      if (!date) continue;
      const days = until(date);
      if (days > cfg.alertLeadDocumentDays) continue;
      out.push({ id: `${kind}:${car.id}`, kind, severity: days < 0 ? 'danger' : 'warning', href: `cars/${car.id}`, label: describe(car), plate: car.plate, date, days });
    }
  }
  for (const car of cars) {
    const logs = s.maintenance.filter((l) => l.carId === car.id && (l.nextServiceOdometer || l.nextServiceDate)).sort((a, b) => b.id - a.id);
    const latest = logs[0];
    if (!latest) continue;
    if (latest.nextServiceOdometer && car.odometer >= latest.nextServiceOdometer - cfg.alertLeadServiceKm) {
      out.push({ id: `service:${car.id}:km`, kind: 'service', severity: car.odometer >= latest.nextServiceOdometer ? 'danger' : 'warning', href: `cars/${car.id}`, label: describe(car), plate: car.plate, odometer: latest.nextServiceOdometer });
    } else if (latest.nextServiceDate && until(latest.nextServiceDate) <= cfg.alertLeadServiceDays) {
      const days = until(latest.nextServiceDate);
      out.push({ id: `service:${car.id}:date`, kind: 'service', severity: days < 0 ? 'danger' : 'warning', href: `cars/${car.id}`, label: describe(car), plate: car.plate, date: latest.nextServiceDate, days });
    }
  }
  for (const r of s.rentals) {
    if (r.status !== 'booked' && r.status !== 'active') continue;
    const car = carById(r.carId); const who = customerById(r.customerId)?.name ?? '';
    const label = car ? `${who} — ${describe(car)}` : who;
    if (r.status === 'booked') {
      const days = until(r.startDate);
      if (days >= 0 && days <= cfg.alertLeadRentalDays) out.push({ id: `bookingStarting:${r.id}`, kind: 'bookingStarting', severity: 'info', href: `rentals/${r.id}`, label, plate: car?.plate, date: r.startDate, time: r.startTime, days });
      continue;
    }
    if (isOverdue(r, now)) out.push({ id: `overdue:${r.id}`, kind: 'overdue', severity: 'danger', href: `rentals/${r.id}`, label, plate: car?.plate, date: r.expectedReturnDate, time: r.expectedReturnTime, days: until(r.expectedReturnDate) });
    else {
      const days = until(r.expectedReturnDate);
      if (days <= cfg.alertLeadRentalDays) out.push({ id: `dueBack:${r.id}`, kind: 'dueBack', severity: 'warning', href: `rentals/${r.id}`, label, plate: car?.plate, date: r.expectedReturnDate, time: r.expectedReturnTime, days });
    }
  }
  for (const r of s.rentals) {
    if (r.status !== 'active') continue;
    const c = customerById(r.customerId);
    if (!c?.licenseExpiry) continue;
    const days = until(c.licenseExpiry);
    if (days > cfg.alertLeadDocumentDays) continue;
    out.push({ id: `license:${c.id}`, kind: 'license', severity: days < 0 ? 'danger' : 'warning', href: `customers/${c.id}`, label: c.name, date: c.licenseExpiry, days });
  }
  for (const t of s.tours) {
    if (t.status !== 'planned') continue;
    const car = t.carId ? carById(t.carId) : null;
    for (const [kind, date] of [['tourStarting', t.startDate], ['tourEnding', t.endDate]]) {
      const days = until(date);
      if (days < 0 || days > cfg.alertLeadTourDays) continue;
      out.push({ id: `${kind}:${t.id}`, kind, severity: 'info', href: `tours/${t.id}`, label: t.destination ? `${t.customerName} — ${t.destination}` : t.customerName, plate: car?.plate, date, days });
    }
  }
  for (const g of s.guides) {
    const theirs = s.tours.filter((x) => x.guideId === g.id && x.status !== 'cancelled');
    if (!theirs.some((x) => x.status === 'done')) continue;
    const owed = guideOwed(g.id);
    if (owed > 0) out.push({ id: `guideOwed:${g.id}`, kind: 'guideOwed', severity: 'warning', href: `guides/${g.id}`, label: g.name, amount: owed });
  }
  const seen = new Set();
  return out.filter((a) => (seen.has(a.id) ? false : seen.add(a.id)))
    .map((a) => ({ ...a, section: SECTION_OF[a.kind] }))
    .sort((a, b) => SEV[a.severity] - SEV[b.severity] || (a.days ?? 999) - (b.days ?? 999));
}
export const visibleAlerts = () => alerts().filter((a) => can(a.section));

/* ---------- validation helpers ---------- */
const req = (v, msg) => { if (v === undefined || v === null || String(v).trim() === '') throw new Error(msg); return String(v).trim(); };
const money0 = (v) => { if (v === '' || v == null) return 0; const n = Math.round(Number(v) * 1000); if (!Number.isFinite(n) || n < 0) throw new Error('Amounts must be zero or more'); return n; };
const int0 = (v) => (v === '' || v == null ? null : Math.max(0, Math.round(Number(v)) || 0));
const time = (v) => (v && /^\d{2}:\d{2}$/.test(v) ? v : null);
const METHODS = ['cash', 'transfer', 'card', 'mobile'];
const method = (v) => (METHODS.includes(v) ? v : 'cash');

/* ---------- rentals ---------- */
/** Future start → booked; today or earlier → active, with the hand-over stamped. Money taken becomes payment rows. */
export function createRental(f) {
  need('rentals');
  const s = db();
  const carId = Number(req(f.carId, 'Choose a car'));
  const customerId = Number(req(f.customerId, 'Choose a customer'));
  const startDate = req(f.startDate, 'Start date is required');
  const end = req(f.expectedReturnDate, 'Expected return date is required');
  if (end < startDate) throw new Error('The return date is before the start date');
  const startTime = time(f.startTime), endTime = time(f.expectedReturnTime);
  const car = carById(carId);
  if (!car || car.status !== 'active') throw new Error('That car is not in service');
  if (findClash(carId, { start: startDate, startTime, end, endTime })) throw new Error('This car is not available for these dates');
  const now = nowParts();
  const status = startDate > now.date ? 'booked' : 'active';
  const id = nextId(s.rentals);
  const odometerOut = int0(f.odometerOut);
  const r = {
    id, carId, customerId, startDate, startTime, expectedReturnDate: end, expectedReturnTime: endTime,
    actualReturnDate: null, actualReturnTime: null,
    handedOverDate: status === 'active' ? now.date : null, handedOverTime: status === 'active' ? (startTime ?? now.time) : null,
    dailyRate: money0(f.dailyRate), agreedTotal: money0(f.agreedTotal), depositAmount: money0(f.depositAmount), depositRefunded: 0,
    odometerOut, odometerIn: null, fuelOut: f.fuelOut || null, fuelIn: null,
    conditionOutNotes: f.conditionOutNotes || '', conditionInNotes: '', status, createdAt: stamp(),
  };
  s.rentals.push(r);
  if (status === 'active' && odometerOut && odometerOut > car.odometer) car.odometer = odometerOut;
  const m = method(f.paymentMethod);
  const paidNow = money0(f.paidNow);
  if (r.depositAmount > 0) addPaymentRow(r.id, r.depositAmount, now.date, m, 'deposit');
  if (paidNow > 0) addPaymentRow(r.id, paidNow, now.date, m, 'rent');
  save();
  return r;
}
function addPaymentRow(rentalId, amount, date, m, type, note = '') {
  const s = db();
  s.payments.push({ id: nextId(s.payments), rentalId, amount, date, method: m, type, note, createdAt: stamp() });
}

/** The single edit path: extending a rental is changing its return date and total here. */
export function updateRental(id, f) {
  need('rentals');
  const r = db().rentals.find((x) => x.id === Number(id));
  if (!r) throw new Error('Rental not found');
  const startDate = req(f.startDate, 'Start date is required');
  const end = req(f.expectedReturnDate, 'Expected return date is required');
  if (end < startDate) throw new Error('The return date is before the start date');
  const startTime = time(f.startTime), endTime = time(f.expectedReturnTime);
  if ((r.status === 'booked' || r.status === 'active') && findClash(r.carId, { start: startDate, startTime, end, endTime }, { excludeRental: r.id })) {
    throw new Error('This car is not available for these dates');
  }
  Object.assign(r, {
    customerId: Number(f.customerId) || r.customerId, startDate, startTime, expectedReturnDate: end, expectedReturnTime: endTime,
    dailyRate: money0(f.dailyRate), agreedTotal: money0(f.agreedTotal), depositAmount: money0(f.depositAmount),
    odometerOut: int0(f.odometerOut), fuelOut: f.fuelOut || null, conditionOutNotes: f.conditionOutNotes || '',
  });
  if (r.depositRefunded > r.depositAmount) r.depositRefunded = r.depositAmount;
  save();
}

/** One tap at pickup: the booking becomes a live rental, stamped with when the car actually left. */
export function startRental(id) {
  need('rentals');
  const s = db();
  const r = s.rentals.find((x) => x.id === Number(id));
  if (!r || r.status !== 'booked') return;
  if (s.rentals.some((x) => x.carId === r.carId && x.status === 'active')) throw new Error('This car is still out on another rental. Close that contract first.');
  if (carById(r.carId)?.status !== 'active') throw new Error('This car is not in service right now');
  const now = nowParts();
  r.status = 'active'; r.handedOverDate = now.date; r.handedOverTime = now.time;
  const car = carById(r.carId);
  if (r.odometerOut && r.odometerOut > car.odometer) car.odometer = r.odometerOut;
  if (!r.odometerOut) r.odometerOut = car.odometer;
  save();
}

/** Closing the contract, settling the balance and refunding the deposit are one bookkeeping act. */
export function returnRental(id, f) {
  need('rentals');
  const r = db().rentals.find((x) => x.id === Number(id));
  if (!r || r.status !== 'active') throw new Error('This rental is not out right now');
  const date = f.actualReturnDate || todayStr();
  const odometerIn = int0(f.odometerIn);
  if (odometerIn && r.odometerOut && odometerIn < r.odometerOut) throw new Error('Odometer in is lower than odometer out');
  const extra = money0(f.extraCharge), collect = money0(f.collectNow), refund = money0(f.refundAmount);
  const held = r.depositAmount - r.depositRefunded;
  if (refund > held) throw new Error('The refund is more than the deposit held');
  Object.assign(r, {
    status: 'returned', actualReturnDate: date, actualReturnTime: time(f.actualReturnTime), odometerIn,
    fuelIn: f.fuelIn || null, conditionInNotes: f.conditionInNotes || '', agreedTotal: r.agreedTotal + extra,
    depositRefunded: Math.min(r.depositAmount, r.depositRefunded + refund),
  });
  const car = carById(r.carId);
  if (odometerIn && odometerIn > car.odometer) car.odometer = odometerIn;
  const m = method(f.paymentMethod);
  if (collect > 0) addPaymentRow(r.id, collect, date, m, 'rent');
  if (refund > 0) addPaymentRow(r.id, refund, date, m, 'deposit_refund');
  save();
}

export function deleteRental(id) {
  needOwner();
  const s = db();
  s.payments = s.payments.filter((p) => p.rentalId !== Number(id));
  s.rentals = s.rentals.filter((r) => r.id !== Number(id));
  save();
}
export function addPayment(rentalId, f) {
  need('rentals');
  const r = db().rentals.find((x) => x.id === Number(rentalId));
  if (!r) throw new Error('Rental not found');
  const amount = money0(f.amount);
  if (amount <= 0) throw new Error('Enter an amount');
  const type = ['rent', 'deposit', 'deposit_refund', 'other'].includes(f.type) ? f.type : 'rent';
  addPaymentRow(r.id, amount, f.date || todayStr(), method(f.method), type, f.note || '');
  if (type === 'deposit_refund') r.depositRefunded = Math.min(r.depositAmount, r.depositRefunded + amount);
  save();
}
export function deletePayment(paymentId) {
  needOwner();
  const s = db();
  const p = s.payments.find((x) => x.id === Number(paymentId));
  if (!p) return;
  s.payments = s.payments.filter((x) => x.id !== p.id);
  if (p.type === 'deposit_refund') {
    const r = s.rentals.find((x) => x.id === p.rentalId);
    if (r) r.depositRefunded = Math.max(0, r.depositRefunded - p.amount);
  }
  save();
}

/* ---------- cars ---------- */
function carFields(f) {
  return {
    plate: req(f.plate, 'Plate number is required').toUpperCase(), make: req(f.make, 'Make is required'), model: req(f.model, 'Model is required'),
    year: int0(f.year), color: f.color || '', odometer: int0(f.odometer) ?? 0, dailyRate: money0(f.dailyRate),
    status: ['active', 'maintenance', 'retired'].includes(f.status) ? f.status : 'active',
    registrationExpiry: f.registrationExpiry || null, insuranceExpiry: f.insuranceExpiry || null, notes: f.notes || '',
  };
}
export function createCar(f) { need('cars'); const s = db(); const c = { id: nextId(s.cars), ...carFields(f), createdAt: stamp() }; s.cars.push(c); save(); return c; }
export function updateCar(id, f) { need('cars'); const c = carById(id); if (!c) throw new Error('Car not found'); Object.assign(c, carFields(f)); save(); }
export function deleteCar(id) {
  needOwner();
  if (db().rentals.some((r) => r.carId === Number(id))) throw new Error('This car has rentals and cannot be deleted. Set it to Retired instead.');
  const s = db(); s.cars = s.cars.filter((c) => c.id !== Number(id)); s.maintenance = s.maintenance.filter((l) => l.carId !== Number(id)); save();
}
export function addMaintenance(carId, f) {
  need('cars');
  const s = db(); const car = carById(carId);
  const odometer = int0(f.odometer);
  s.maintenance.push({ id: nextId(s.maintenance), carId: car.id, date: f.date || todayStr(), odometer, description: req(f.description, 'Describe what was done'), cost: money0(f.cost), nextServiceOdometer: int0(f.nextServiceOdometer), nextServiceDate: f.nextServiceDate || null, createdAt: stamp() });
  if (odometer && odometer > car.odometer) car.odometer = odometer;
  save();
}
export function deleteMaintenance(id) { needOwner(); const s = db(); s.maintenance = s.maintenance.filter((l) => l.id !== Number(id)); save(); }

/* ---------- customers ---------- */
function customerFields(f) {
  return {
    name: req(f.name, 'Full name is required'), phone: req(f.phone, 'Phone is required'), licenseNumber: f.licenseNumber || '',
    licenseExpiry: f.licenseExpiry || null, nationalId: f.nationalId || '', address: f.address || '', notes: f.notes || '', flagged: f.flagged === 'on',
  };
}
export function createCustomer(f) { need('customers'); const s = db(); const c = { id: nextId(s.customers), ...customerFields(f), createdAt: stamp() }; s.customers.push(c); save(); return c; }
export function updateCustomer(id, f) { need('customers'); const c = customerById(id); if (!c) throw new Error('Customer not found'); Object.assign(c, customerFields(f)); save(); }
export function deleteCustomer(id) {
  needOwner();
  if (db().rentals.some((r) => r.customerId === Number(id))) throw new Error('This customer has rentals and cannot be deleted.');
  const s = db(); s.customers = s.customers.filter((c) => c.id !== Number(id)); save();
}

/* ---------- money ---------- */
export function addExpense(f) {
  need('money');
  const s = db();
  const amount = money0(f.amount);
  if (amount <= 0) throw new Error('Enter an amount');
  s.expenses.unshift({ id: nextId(s.expenses), carId: f.carId ? Number(f.carId) : null, amount, date: f.date || todayStr(), category: ['maintenance', 'insurance', 'registration', 'fuel', 'fine', 'other'].includes(f.category) ? f.category : 'other', description: f.description || '', createdAt: stamp() });
  s.expenses.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  save();
}
export function deleteExpense(id) { need('money'); const s = db(); s.expenses = s.expenses.filter((e) => e.id !== Number(id)); save(); }

/* ---------- tours & guides ---------- */
function tourFields(f) {
  const startDate = req(f.startDate, 'Start date is required');
  const endDate = req(f.endDate, 'End date is required');
  if (endDate < startDate) throw new Error('The end date is before the start date');
  return {
    guideId: Number(req(f.guideId, 'Choose a tour guide')), carId: f.carId ? Number(f.carId) : null,
    customerName: req(f.customerName, 'Customer name is required'), startDate, endDate, destination: f.destination || '',
    carFee: money0(f.carFee), tourFee: money0(f.tourFee), otherFee: money0(f.otherFee), otherNote: f.otherNote || '', collected: money0(f.collected),
  };
}
export function createTour(f) {
  need('guides');
  const s = db(); const t = tourFields(f);
  if (t.carId && findClash(t.carId, { start: t.startDate, end: t.endDate })) throw new Error('This car is not available for these dates');
  const row = { id: nextId(s.tours), ...t, status: t.endDate < todayStr() ? 'done' : 'planned', createdAt: stamp() };
  s.tours.push(row); save(); return row;
}
export function updateTour(id, f) {
  need('guides');
  const x = tourById(id); const t = tourFields(f);
  if (t.carId && x.status === 'planned' && findClash(t.carId, { start: t.startDate, end: t.endDate }, { excludeTour: x.id })) throw new Error('This car is not available for these dates');
  Object.assign(x, t);
  if (x.status === 'planned' && x.endDate < todayStr()) x.status = 'done';
  save();
}
export function setTourStatus(id, status) {
  need('guides');
  const x = tourById(id);
  if (status === 'planned' && x.carId && findClash(x.carId, { start: x.startDate, end: x.endDate }, { excludeTour: x.id })) throw new Error('This car is not available for these dates');
  x.status = status; save();
}
export function deleteTour(id) { needOwner(); const s = db(); s.tours = s.tours.filter((t) => t.id !== Number(id)); s.payouts = s.payouts.filter((p) => p.tourId !== Number(id)); save(); }
export function createGuide(f) {
  need('guides'); const s = db();
  const g = { id: nextId(s.guides), name: req(f.name, 'Tour guide name is required'), phone: req(f.phone, 'Phone number is required'), licenseNumber: f.licenseNumber || '', notes: f.notes || '', active: true };
  s.guides.push(g); save(); return g;
}
export function updateGuide(id, f) {
  need('guides'); const g = guideById(id);
  Object.assign(g, { name: req(f.name, 'Tour guide name is required'), phone: req(f.phone, 'Phone number is required'), licenseNumber: f.licenseNumber || '', notes: f.notes || '', active: f.active !== 'off' });
  save();
}
export function addPayout(guideId, f) {
  need('guides'); const s = db();
  const amount = money0(f.amount);
  if (amount <= 0) throw new Error('Enter an amount');
  const p = { id: nextId(s.payouts), guideId: Number(guideId), tourId: f.tourId ? Number(f.tourId) : null, amount, date: f.date || todayStr(), method: method(f.method), note: f.note || '', createdAt: stamp() };
  s.payouts.push(p); save(); return p;
}
export function deletePayout(id) { needOwner(); const s = db(); s.payouts = s.payouts.filter((p) => p.id !== Number(id)); save(); }

/* ---------- settings (owner only) ---------- */
export function setPermission(userId, section, on) {
  needOwner(); const u = db().users.find((x) => x.id === Number(userId));
  if (u && u.role !== 'owner' && SECTIONS.includes(section)) { u.perms[section] = !!on; save(); }
}
export function setActive(userId, active) {
  needOwner(); const u = db().users.find((x) => x.id === Number(userId));
  if (!u || u.id === me().id) throw new Error('You cannot deactivate yourself');
  u.active = !!active; save();
}
export function addUser(f) {
  needOwner(); const s = db();
  const role = f.role === 'owner' ? 'owner' : 'staff';
  const all = role === 'owner';
  s.users.push({ id: nextId(s.users), name: req(f.name, 'Name is required'), role, active: true, perms: Object.fromEntries(SECTIONS.map((k) => [k, all])) });
  save();
}
export function saveSettings(f) {
  needOwner(); const st = db().settings;
  for (const k of ['businessName', 'businessPhone', 'businessAddress', 'contractTerms']) if (k in f) st[k] = f[k];
  for (const k of ['alertLeadRentalDays', 'alertLeadDocumentDays', 'alertLeadServiceDays', 'alertLeadServiceKm', 'alertLeadTourDays', 'turnaroundGapHours']) {
    if (k in f) { const n = Number(f[k]); if (Number.isFinite(n) && n >= 0) st[k] = Math.min(Math.round(n), k === 'alertLeadServiceKm' ? 50000 : 365); }
  }
  save();
}
