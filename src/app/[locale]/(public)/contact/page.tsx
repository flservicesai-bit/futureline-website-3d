import { getTranslations } from 'next-intl/server';
import { ArrowRight, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { metadataFor } from '@/lib/seo';
import { getPublicContact } from '@/lib/brand';
import { SocialIcon } from '@/components/contact/ContactLinks';
import { SectionEyebrow } from '@/components/ui/SectionEyebrow';
import { FadeUp } from '@/components/motion/FadeUp';

export const dynamic = 'force-dynamic';
export const generateMetadata = metadataFor('contact', '/contact');

const SOCIAL_NAMES = { instagram: 'Instagram', linkedin: 'LinkedIn', youtube: 'YouTube', tiktok: 'TikTok', x: 'X' } as const;

/** Contact details from Admin > Brand. Channels left empty there are not shown. */
export default async function ContactPage() {
  const t = await getTranslations('contactPage');
  const tf = await getTranslations('footer');
  const c = await getPublicContact();

  const channels = [
    c.whatsapp && {
      icon: MessageCircle,
      label: t('whatsapp'),
      value: c.whatsapp.display,
      ltr: true,
      href: c.whatsapp.href,
      external: true,
      note: t('whatsappNote'),
    },
    c.email && { icon: Mail, label: t('email'), value: c.email, ltr: true, href: `mailto:${c.email}`, note: t('emailNote') },
    c.phone && { icon: Phone, label: t('phone'), value: c.phone.display, ltr: true, href: c.phone.href, note: t('phoneNote') },
    { icon: MapPin, label: t('location'), value: c.address || tf('location'), note: t('locationNote') },
  ].filter(Boolean) as { icon: typeof Mail; label: string; value: string; ltr?: boolean; href?: string; external?: boolean; note: string }[];

  return (
    <main className="fl-light relative bg-canvas text-ink">
      <section className="px-4 pt-16 pb-12 sm:px-6 md:pt-24 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionEyebrow>{t('eyebrow')}</SectionEyebrow>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-navy md:text-5xl">{t('heading')}</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-muted md:text-lg">{t('lede')}</p>
        </div>
      </section>

      <section className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {channels.map(({ icon: Icon, label, value, ltr, href, external, note }, i) => {
            const body = (
              <>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-teal/10 text-teal-ink">
                  <Icon size={20} aria-hidden />
                </span>
                <span className="mt-5 block text-xs font-medium uppercase tracking-[0.18em] text-ink-muted">{label}</span>
                <span className={`mt-1.5 block w-full text-lg font-semibold text-navy ${ltr ? 'break-all text-start rtl:text-right' : 'break-words'}`} dir={ltr ? 'ltr' : 'auto'}>
                  {ltr ? <bdi>{value}</bdi> : value}
                </span>
                <span className="mt-2 block text-sm leading-relaxed text-ink-muted">{note}</span>
              </>
            );
            const card =
              'flex h-full flex-col items-start rounded-xl border border-hairline bg-canvas-card p-6 text-start transition duration-200';
            return (
              <FadeUp key={label} delay={i * 0.05}>
                {href ? (
                  <a
                    href={href}
                    {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    data-cursor="hover"
                    className={`${card} hover:-translate-y-0.5 hover:border-teal/40 hover:shadow-[0_12px_32px_-12px_rgba(1,28,65,0.18)]`}
                  >
                    {body}
                  </a>
                ) : (
                  <div className={card}>{body}</div>
                )}
              </FadeUp>
            );
          })}
        </div>

        {c.socials.length > 0 && (
          <div className="mx-auto mt-10 max-w-7xl">
            <h2 className="text-sm font-semibold text-navy">{t('followUs')}</h2>
            <ul className="mt-4 flex flex-wrap gap-3">
              {c.socials.map((s) => (
                <li key={s.key}>
                  <a
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-cursor="hover"
                    className="flex items-center gap-2 rounded-full border border-hairline bg-canvas-card px-4 py-2 text-sm font-medium text-navy transition-colors hover:border-teal/40 hover:text-teal-ink"
                  >
                    <SocialIcon name={s.key} size={16} />
                    {SOCIAL_NAMES[s.key]}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="border-t border-hairline bg-canvas-card px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-2">
          {[
            { href: '/get-started', title: t('projectTitle'), body: t('projectBody') },
            { href: '/courses#enquiry', title: t('coursesTitle'), body: t('coursesBody') },
          ].map((x) => (
            <Link
              key={x.href}
              href={x.href}
              data-cursor="hover"
              className="group flex items-center justify-between gap-6 rounded-xl border border-hairline bg-canvas p-6 transition-colors hover:border-teal/40"
            >
              <span>
                <span className="block text-lg font-semibold text-navy">{x.title}</span>
                <span className="mt-1 block text-sm text-ink-muted">{x.body}</span>
              </span>
              <ArrowRight size={20} aria-hidden className="flex-shrink-0 text-teal-ink transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
