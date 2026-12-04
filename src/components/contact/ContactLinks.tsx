import { Instagram, Linkedin, Mail, MapPin, MessageCircle, Phone, Twitter, Youtube } from 'lucide-react';
import type { PublicContact } from '@/lib/brand';

const SOCIAL_LABEL: Record<PublicContact['socials'][number]['key'], string> = {
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  x: 'X',
};

function TikTok({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" />
      <path d="M14 3c.4 2.6 2.2 4.4 5 4.6" />
    </svg>
  );
}

export function SocialIcon({ name, size = 18 }: { name: PublicContact['socials'][number]['key']; size?: number }) {
  switch (name) {
    case 'instagram':
      return <Instagram size={size} aria-hidden />;
    case 'linkedin':
      return <Linkedin size={size} aria-hidden />;
    case 'youtube':
      return <Youtube size={size} aria-hidden />;
    case 'x':
      return <Twitter size={size} aria-hidden />;
    case 'tiktok':
      return <TikTok size={size} />;
  }
}

/** Social links as a row of round icon buttons. */
export function SocialRow({ socials, className = '' }: { socials: PublicContact['socials']; className?: string }) {
  if (!socials.length) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {socials.map((s) => (
        <li key={s.key}>
          <a
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={SOCIAL_LABEL[s.key]}
            title={SOCIAL_LABEL[s.key]}
            data-cursor="hover"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-hairline text-ink-muted transition-colors hover:border-teal/40 hover:text-teal-ink"
          >
            <SocialIcon name={s.key} size={16} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Email, WhatsApp, phone and address as a plain list (footer). */
export function ContactList({ contact, location, labels }: { contact: PublicContact; location: string; labels: { email: string; whatsapp: string; phone: string; address: string } }) {
  const item = 'flex items-start gap-2.5 text-sm text-ink-muted';
  const link = 'transition-colors hover:text-teal-ink';
  return (
    <ul className="space-y-3">
      {contact.email && (
        <li className={item}>
          <Mail size={15} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
          <a href={`mailto:${contact.email}`} className={`${link} break-all`} data-cursor="hover">
            <span className="sr-only">{labels.email}: </span>
            {contact.email}
          </a>
        </li>
      )}
      {contact.whatsapp && (
        <li className={item}>
          <MessageCircle size={15} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
          <a href={contact.whatsapp.href} target="_blank" rel="noopener noreferrer" className={link} data-cursor="hover">
            <span className="sr-only">{labels.whatsapp}: </span>
            <bdi dir="ltr">{contact.whatsapp.display}</bdi>
          </a>
        </li>
      )}
      {contact.phone && (
        <li className={item}>
          <Phone size={15} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
          <a href={contact.phone.href} className={link} data-cursor="hover">
            <span className="sr-only">{labels.phone}: </span>
            <bdi dir="ltr">{contact.phone.display}</bdi>
          </a>
        </li>
      )}
      <li className={item}>
        <MapPin size={15} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
        <span dir="auto">
          <span className="sr-only">{labels.address}: </span>
          {contact.address || location}
        </span>
      </li>
    </ul>
  );
}
