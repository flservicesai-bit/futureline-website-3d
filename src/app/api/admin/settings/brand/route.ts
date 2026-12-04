import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { CONTACT_FIELDS } from '@/lib/brand';

// The only fields this form may write.
const WRITABLE = new Set<string>([
  'companyName', 'tagline', 'primaryColor', 'accentColor', 'logo', 'contactEmail', 'tourismEmail',
  'bankPayee', 'receiptWhatsapp', ...CONTACT_FIELDS,
]);

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'ADMIN') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const settings = await prisma.brandSettings.findFirst();
    const defaults = {
      companyName: 'FutureLine',
      tagline: 'Design • Deploy • Evolve',
      primaryColor: '#011C41',
      accentColor: '#1466DE',
      logo: '',
      contactEmail: 'flservices.ai@gmail.com',
      tourismEmail: 'authentic.tour.om@gmail.com',
      bankPayee: 'Musab Al Sabahi, 96532326',
      receiptWhatsapp: '96532326',
    };
    return NextResponse.json({ ...defaults, ...settings });
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || session.user.role !== 'ADMIN') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json();
    const data: Record<string, string | null> = {};
    for (const [k, v] of Object.entries(body ?? {})) {
      if (!WRITABLE.has(k)) continue;
      if (v != null && typeof v !== 'string') continue;
      const value = typeof v === 'string' ? v.trim().slice(0, 300) : null;
      // Contact fields are optional: an empty box clears them.
      data[k] = (CONTACT_FIELDS as readonly string[]).includes(k) ? value || null : value ?? '';
    }
    let settings = await prisma.brandSettings.findFirst();
    if (settings) {
      settings = await prisma.brandSettings.update({ where: { id: settings.id }, data });
    } else {
      settings = await prisma.brandSettings.create({ data });
    }
    return NextResponse.json(settings);
  } catch (error: any) {
    return NextResponse.json({ error: "An error occurred" }, { status: 400 });
  }
}
