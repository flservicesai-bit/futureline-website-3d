import { prisma } from './prisma';
import { tgEscape } from './telegram';

/**
 * The daily visitor report sent to the admin Telegram chat. Days are Oman
 * days (Asia/Muscat, UTC+4, no daylight saving).
 */

const MUSCAT_OFFSET_MS = 4 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Start (UTC instant) of the Oman day `daysAgo` days before today. */
export function muscatDayStart(daysAgo: number, now = new Date()): Date {
  const local = new Date(now.getTime() + MUSCAT_OFFSET_MS);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnight - MUSCAT_OFFSET_MS - daysAgo * DAY_MS);
}

/** Start of the Oman day for a YYYY-MM-DD string. */
export function muscatDateStart(ymd: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - MUSCAT_OFFSET_MS);
}

/** "/ar/courses/x" and "/courses/x" are the same page for the report. */
function pagePath(path: string) {
  return path.replace(/^\/(en|ar)(?=\/|$)/, '') || '/';
}

function top<T extends string>(counts: Map<T, number>, n: number) {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

async function dayVisitors(start: Date) {
  const rows = await prisma.pageView.groupBy({
    by: ['visitorId'],
    where: { createdAt: { gte: start, lt: new Date(start.getTime() + DAY_MS) } },
  });
  return rows.length;
}

export async function buildVisitorReport(start: Date): Promise<string> {
  const end = new Date(start.getTime() + DAY_MS);
  const range = { gte: start, lt: end };

  const [views, prevVisitors, weekVisitors, signups, leads, waitlist, paid] = await Promise.all([
    prisma.pageView.findMany({
      where: { createdAt: range },
      select: { path: true, referrer: true, visitorId: true, device: true },
      orderBy: { createdAt: 'asc' },
      take: 100_000,
    }),
    dayVisitors(new Date(start.getTime() - DAY_MS)),
    Promise.all([...Array(7)].map((_, i) => dayVisitors(new Date(start.getTime() - i * DAY_MS)))),
    prisma.user.count({ where: { createdAt: range } }),
    prisma.lead.count({ where: { createdAt: range } }),
    prisma.lead.count({ where: { createdAt: range, tags: { startsWith: 'waitlist' } } }),
    prisma.order.aggregate({
      where: { paidAt: range, paymentStatus: 'COMPLETED' },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);

  // Per visitor: their first referrer of the day and their device.
  const visitors = new Map<string, { ref: string | null; device: string }>();
  const pages = new Map<string, number>();
  const demos = new Map<string, number>();
  for (const v of views) {
    if (!visitors.has(v.visitorId)) visitors.set(v.visitorId, { ref: v.referrer, device: v.device });
    else if (!visitors.get(v.visitorId)!.ref && v.referrer) visitors.get(v.visitorId)!.ref = v.referrer;
    const p = pagePath(v.path);
    if (p.startsWith('/demos/')) {
      const name = p.split('/')[2] || 'demo';
      demos.set(name, (demos.get(name) ?? 0) + 1);
    } else {
      pages.set(p, (pages.get(p) ?? 0) + 1);
    }
  }
  const sources = new Map<string, number>();
  let mobile = 0;
  for (const { ref, device } of visitors.values()) {
    const key = ref ?? 'Direct / apps';
    sources.set(key, (sources.get(key) ?? 0) + 1);
    if (device === 'mobile') mobile++;
  }

  const count = visitors.size;
  const diff = count - prevVisitors;
  const trend = prevVisitors === 0 ? '' : ` (${diff >= 0 ? '+' : ''}${diff} vs day before)`;
  const pct = (n: number) => (count ? Math.round((n / count) * 100) : 0);
  const day = new Date(start.getTime() + MUSCAT_OFFSET_MS).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const list = (rows: [string, number][]) =>
    rows.length ? rows.map(([k, n]) => `  ${n} · ${tgEscape(k)}`).join('\n') : '  none';

  const lines = [
    `📊 <b>futureline.ai: ${tgEscape(day)}</b>`,
    '',
    `👥 Visitors: <b>${count}</b>${trend}`,
    `📄 Page views: <b>${views.length}</b>`,
    `📱 Mobile ${pct(mobile)}% · 💻 Desktop ${pct(count - mobile)}%`,
    `🗓 Last 7 days: ${weekVisitors.reduce((a, b) => a + b, 0)} visitors`,
    '',
    '<b>Top pages</b>',
    list(top(pages, 6)),
    '',
    '<b>Where visitors came from</b>',
    list(top(sources, 5)),
  ];
  if (demos.size) lines.push('', '<b>Demos opened</b>', list(top(demos, 6)));
  lines.push(
    '',
    '<b>Business</b>',
    `  New accounts: ${signups}`,
    `  New leads: ${leads}${waitlist ? ` (${waitlist} course waitlist)` : ''}`,
    `  Paid orders: ${paid._count._all}${paid._count._all ? ` · ${(paid._sum.amount ?? 0).toFixed(3)} OMR` : ''}`,
  );
  return lines.join('\n');
}
