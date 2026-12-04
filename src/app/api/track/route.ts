import { createHash } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getClientIp } from '@/lib/rateLimit';

/**
 * Page-view beacon from PageViewTracker (and the /demos pages). Saves one
 * PageView row for the daily Telegram report. Always answers 204 so a beacon
 * never shows an error in the visitor's console.
 */

const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|axios|node-fetch|go-http/i;
// Signed-in areas are not public traffic.
const PRIVATE = /^\/(?:(?:en|ar)\/)?(?:admin|dashboard|instructor|api)(?:\/|$)/;
const OWN_HOSTS = new Set(['futureline.ai', 'www.futureline.ai', 'localhost', '127.0.0.1', '38.54.116.46']);

// Per-IP cap, in memory: the site runs as one process.
const WINDOW_MS = 60_000;
const LIMIT = 60;
const hits = new Map<string, { n: number; until: number }>();
function allowed(ip: string) {
  const now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.until < now) {
    hits.set(ip, { n: 1, until: now + WINDOW_MS });
    return true;
  }
  h.n += 1;
  return h.n <= LIMIT;
}

/** Same person, same day → same id. A new day gets a new salt, so ids never link across days. */
function visitorId(ip: string, ua: string) {
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.NEXTAUTH_SECRET || 'futureline';
  return createHash('sha256').update(`${salt}|${day}|${ip}|${ua}`).digest('hex').slice(0, 32);
}

function referrerHost(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
    return host && !OWN_HOSTS.has(host) ? host.slice(0, 100) : null;
  } catch {
    return null;
  }
}

const done = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  try {
    const ua = req.headers.get('user-agent') || '';
    if (!ua || BOT.test(ua)) return done();
    const ip = getClientIp(req);
    if (!allowed(ip)) return done();

    // sendBeacon posts text/plain, so read the body as text.
    const body = JSON.parse((await req.text()).slice(0, 2000) || '{}');
    const path = typeof body?.p === 'string' ? body.p.split(/[?#]/)[0].slice(0, 300) : '';
    if (!path.startsWith('/') || PRIVATE.test(path)) return done();

    await prisma.pageView.create({
      data: {
        path,
        referrer: referrerHost(body?.r),
        visitorId: visitorId(ip, ua),
        device: /mobi|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop',
      },
    });
  } catch (err) {
    console.error('[track]', (err as Error).message);
  }
  return done();
}
