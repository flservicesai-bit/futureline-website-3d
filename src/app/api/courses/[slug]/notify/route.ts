import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { rateLimit, getRateLimitHeaders, getClientIp } from '@/lib/rateLimit';
import { notifyAdminNewLead } from '@/lib/notifications';
import { alertNewLead } from '@/lib/admin-alerts';

/**
 * "Notify me" on a coming-soon course. The visitor signs in (with Google from
 * the button) first, so the name and email come from their account, not a
 * form. Saves them as a lead tagged waitlist,<slug> (once per email and
 * course) so the admin can email them when the course opens. Only works while
 * the course is public and coming soon.
 */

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

    const session = await getServerSession(authOptions);
    const email = session?.user?.email?.trim().toLowerCase();
    if (!email) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
    const name = session?.user?.name?.trim() || email.split('@')[0];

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
        phone: null,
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

    notifyAdminNewLead({ name, email, tourType: topic, message, source });
    alertNewLead({ id: lead.id, name, email, phone: null, topic, source, message });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Coming-soon notify error:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
