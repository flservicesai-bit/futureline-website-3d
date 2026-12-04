import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { HONEYPOT_FIELD } from '@/components/Honeypot';
import { formatZodError } from '@/lib/validations';
import { rateLimit, getRateLimitHeaders, getClientIp } from '@/lib/rateLimit';
import { notifyAdminNewLead } from '@/lib/notifications';
import { alertNewLead } from '@/lib/admin-alerts';

/**
 * "Notify me" on a coming-soon course. Saves the visitor as a lead tagged
 * waitlist,<slug> (once per email and course) so the admin can email them
 * when the course opens. Only works while the course is public and coming soon.
 */
const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(200),
  phone: z.string().trim().max(30).optional().nullable(),
});

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const ip = getClientIp(req);
    const rl = await rateLimit(`notify:${ip}`, 5, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.' },
        { status: 429, headers: getRateLimitHeaders(rl.remaining, rl.resetIn) },
      );
    }

    const body = await req.json().catch(() => null);
    const trap = body?.[HONEYPOT_FIELD];
    if (typeof trap === 'string' && trap.trim() !== '') return NextResponse.json({ success: true });

    const parsed = schema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    const { name, email, phone } = parsed.data;

    const { slug } = await params;
    const course = await prisma.course.findUnique({
      where: { slug },
      select: { title: true, slug: true, status: true, approvalStatus: true, comingSoon: true },
    });
    if (!course || course.status !== 'PUBLISHED' || course.approvalStatus !== 'APPROVED' || !course.comingSoon) {
      return NextResponse.json({ error: 'This course is not taking sign-ups.' }, { status: 404 });
    }

    const tags = `waitlist,${course.slug}`;
    const topic = `${course.title} — waitlist`;
    const existing = await prisma.lead.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, tags },
      select: { id: true },
    });
    if (existing) return NextResponse.json({ success: true, already: true });

    const [firstName, ...rest] = name.split(/\s+/);
    const message = `Asked to be told when "${course.title}" opens.`;
    const source = 'Coming Soon';
    const lead = await prisma.lead.create({
      data: {
        firstName,
        lastName: rest.join(' '),
        email,
        phone: phone || null,
        tourType: topic,
        message,
        source,
        tags,
        stage: 'NEW',
        priority: 'MEDIUM',
        activities: {
          create: { type: 'LEAD_CREATED', description: `Joined the waitlist for ${course.title}` },
        },
      },
      select: { id: true },
    });

    notifyAdminNewLead({ name, email, phone: phone || undefined, tourType: topic, message, source });
    alertNewLead({ id: lead.id, name, email, phone, topic, source, message });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Coming-soon notify error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
