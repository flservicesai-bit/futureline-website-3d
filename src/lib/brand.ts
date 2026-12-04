import { prisma } from '@/lib/prisma';

const DEFAULTS = {
  companyName: 'FutureLine',
  tagline: 'Design • Deploy • Evolve',
  primaryColor: '#011C41',
  accentColor: '#1466DE',
  logo: null as string | null,
  contactEmail: 'flservices.ai@gmail.com',
  tourismEmail: 'authentic.tour.om@gmail.com',
  bankPayee: 'Musab Al Sabahi, 96532326',
  receiptWhatsapp: '96532326',
  contactPhone: null as string | null,
  contactWhatsapp: null as string | null,
  contactAddress: null as string | null,
  instagramUrl: null as string | null,
  linkedinUrl: null as string | null,
  youtubeUrl: null as string | null,
  tiktokUrl: null as string | null,
  xUrl: null as string | null,
};

export async function getBrandSettings() {
  try {
    const settings = await prisma.brandSettings.findFirst();
    return {
      ...DEFAULTS,
      ...settings,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/** Admin > Brand fields that hold public contact details. */
export const CONTACT_FIELDS = [
  'contactPhone',
  'contactWhatsapp',
  'contactAddress',
  'instagramUrl',
  'linkedinUrl',
  'youtubeUrl',
  'tiktokUrl',
  'xUrl',
] as const;

/** Omani numbers are 8 digits; add the 968 country code when it's missing. */
function intlDigits(raw: string) {
  const d = raw.replace(/\D/g, '').replace(/^00/, '');
  return d.length === 8 ? `968${d}` : d;
}

/** "+968 9123 4567" for display. */
function displayPhone(raw: string) {
  const d = intlDigits(raw);
  return d.startsWith('968') && d.length === 11 ? `+968 ${d.slice(3, 7)} ${d.slice(7)}` : `+${d}`;
}

function safeUrl(raw: string | null | undefined) {
  if (!raw?.trim()) return null;
  try {
    const u = new URL(raw.trim().startsWith('http') ? raw.trim() : `https://${raw.trim()}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export type PublicContact = {
  email: string | null;
  phone: { display: string; href: string } | null;
  whatsapp: { display: string; href: string } | null;
  address: string | null;
  socials: { key: 'instagram' | 'linkedin' | 'youtube' | 'tiktok' | 'x'; href: string }[];
};

/** The contact details shown in the footer and on /contact. Blank ones are left out. */
export async function getPublicContact(): Promise<PublicContact> {
  const s = await getBrandSettings();
  const phone = s.contactPhone?.trim();
  const wa = s.contactWhatsapp?.trim();
  const socials = (
    [
      ['instagram', s.instagramUrl],
      ['linkedin', s.linkedinUrl],
      ['youtube', s.youtubeUrl],
      ['tiktok', s.tiktokUrl],
      ['x', s.xUrl],
    ] as const
  )
    .map(([key, url]) => ({ key, href: safeUrl(url) }))
    .filter((x): x is PublicContact['socials'][number] => !!x.href);

  return {
    email: s.contactEmail?.trim() || null,
    phone: phone && intlDigits(phone).length >= 8 ? { display: displayPhone(phone), href: `tel:+${intlDigits(phone)}` } : null,
    whatsapp: wa && intlDigits(wa).length >= 8 ? { display: displayPhone(wa), href: `https://wa.me/${intlDigits(wa)}` } : null,
    address: s.contactAddress?.trim() || null,
    socials,
  };
}
