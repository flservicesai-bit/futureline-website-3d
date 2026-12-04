import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { buildVisitorReport, muscatDateStart, muscatDayStart } from '@/lib/visitor-report';
import { sendTelegram, telegramConfigured } from '@/lib/telegram';

/**
 * Sends yesterday's visitor report (Oman time) to the admin Telegram chat.
 * Called every morning by the futureline-daily-report systemd timer on the
 * server, authorised with DAILY_REPORT_SECRET:
 *   curl -fsS -X POST -H "Authorization: Bearer $DAILY_REPORT_SECRET" \
 *     http://127.0.0.1:5000/api/internal/daily-report
 * ?date=YYYY-MM-DD reports another day; ?dry=1 returns the text without sending.
 */
function authorised(req: Request) {
  const secret = process.env.DAILY_REPORT_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get('authorization') || '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const url = new URL(req.url);
  const date = url.searchParams.get('date');
  const start = date ? muscatDateStart(date) : muscatDayStart(1);
  if (!start) return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });

  const text = await buildVisitorReport(start);
  if (url.searchParams.get('dry') === '1') return NextResponse.json({ sent: false, text });
  if (!telegramConfigured()) return NextResponse.json({ error: 'Telegram is not configured' }, { status: 503 });

  const sent = await sendTelegram(text);
  return NextResponse.json({ sent }, { status: sent ? 200 : 502 });
}
