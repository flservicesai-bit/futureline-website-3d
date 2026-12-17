import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, BarChart3, Boxes, Check, ExternalLink, Receipt, ShieldCheck, Users } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { metadataFor } from '@/lib/seo';
import { SectionEyebrow } from '@/components/ui/SectionEyebrow';
import { FadeUp } from '@/components/motion/FadeUp';

export const generateMetadata = metadataFor('projects', '/projects');

/** System font stack used by the Luban POS demo (SF Pro on Apple devices). */
const APPLE_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Helvetica Neue', Inter, 'Segoe UI', system-ui, sans-serif";

/** The three projects shown with a screenshot of their demo (public/projects/). */
const SHOWCASE = [
  { key: 'restaurant', demo: '/demos/restaurant/index.html', name: 'Ember & Olive Kitchen' },
  { key: 'warehouse', demo: '/demos/warehouse/index.html', name: 'Trailhead Outdoor Supply' },
  { key: 'carRental', demo: '/demos/car-rental/index.html', name: 'Wadi Drive' },
] as const;
const SHOT: Record<(typeof SHOWCASE)[number]['key'], string> = {
  restaurant: '/projects/restaurant.webp',
  warehouse: '/projects/warehouse.webp',
  carRental: '/projects/car-rental.webp',
};

type T = Awaited<ReturnType<typeof getTranslations<'projectsPage'>>>;

/** One project: copy and a "try the demo" button beside a framed screenshot of it. */
function ShowcaseProject({ t, k, demo, name, flip }: { t: T; k: (typeof SHOWCASE)[number]['key']; demo: string; name: string; flip: boolean }) {
  const features = t.raw(`${k}.features`) as string[];
  const tries = t.raw(`${k}.try`) as string[];
  return (
    <section className="px-4 pb-16 sm:px-6 lg:px-8">
      <FadeUp>
        <article className="mx-auto grid max-w-7xl gap-10 rounded-2xl border border-hairline bg-canvas-card p-6 md:p-10 lg:grid-cols-2 lg:items-center lg:gap-14">
          <div className={flip ? 'lg:order-2' : ''}>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-ink">{t(`${k}.kind`)}</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-navy">{t(`${k}.title`)}</h2>
            <p className="mt-4 text-base leading-relaxed text-ink-muted">{t(`${k}.body`)}</p>
            <ul className="mt-6 space-y-3">
              {features.map((f) => (
                <li key={f} className="flex items-start gap-3 text-sm text-navy">
                  <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-teal/10 text-teal-ink">
                    <Check size={14} aria-hidden />
                  </span>
                  <span className="leading-relaxed">{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={demo}
                target="_blank"
                rel="noopener"
                data-cursor="hover"
                className="inline-flex items-center gap-2 rounded-lg bg-navy px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-ink"
              >
                {t('openDemo')}
                <ExternalLink size={16} aria-hidden />
              </a>
              <span className="text-xs text-ink-muted">{t('demoNote')}</span>
            </div>
          </div>
          <div className={`space-y-5 ${flip ? 'lg:order-1' : ''}`}>
            <a href={demo} target="_blank" rel="noopener" data-cursor="hover" className="group block">
              <div dir="ltr" className="overflow-hidden rounded-xl border border-navy/10 bg-white shadow-[0_30px_60px_-25px_rgba(1,28,65,0.45)]">
                <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
                  <span className="h-2 w-2 rounded-full bg-red-300" />
                  <span className="h-2 w-2 rounded-full bg-amber-300" />
                  <span className="h-2 w-2 rounded-full bg-emerald-300" />
                  <span className="ms-3 font-semibold text-slate-500">{name}</span>
                </div>
                <Image
                  src={SHOT[k]}
                  alt={t(`${k}.alt`)}
                  width={1200}
                  height={722}
                  sizes="(min-width: 1024px) 560px, 100vw"
                  className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.02]"
                />
              </div>
            </a>
            <div className="rounded-xl border border-hairline bg-canvas p-5">
              <p className="text-sm font-semibold text-ink">{t('tryHeading')}</p>
              <ul className="mt-3 space-y-2">
                {tries.map((line) => (
                  <li key={line} className="flex items-start gap-2 text-sm text-ink-muted">
                    <Check size={15} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </article>
      </FadeUp>
    </section>
  );
}

/** Our work, with live demos visitors can try. */
export default async function ProjectsPage() {
  const t = await getTranslations('projectsPage');
  const features = [
    { icon: Receipt, key: 'featSell', color: '#0071e3' },
    { icon: Users, key: 'featRoles', color: '#af52de' },
    { icon: Boxes, key: 'featStock', color: '#ff9f0a' },
    { icon: BarChart3, key: 'featReports', color: '#34c759' },
    { icon: ShieldCheck, key: 'featSafe', color: '#5856d6' },
  ] as const;
  const tryRoles = ['tryOwner', 'tryCashier', 'tryViewer'] as const;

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
        <FadeUp>
          {/* Styled like the demo itself: Apple-style system type, white surface, one blue accent. */}
          <article
            style={{ fontFamily: APPLE_FONT }}
            className="relative mx-auto grid max-w-7xl gap-10 overflow-hidden rounded-[28px] bg-white p-6 text-[#1d1d1f] shadow-[0_2px_6px_rgba(0,0,0,0.06),0_30px_80px_-30px_rgba(0,0,0,0.45)] md:p-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-14"
          >
            <div aria-hidden className="pointer-events-none absolute -end-32 -top-40 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(0,113,227,0.14),transparent_65%)]" />
            <div aria-hidden className="pointer-events-none absolute -bottom-48 end-1/3 h-[26rem] w-[26rem] rounded-full bg-[radial-gradient(circle,rgba(255,159,10,0.12),transparent_65%)]" />
            <div className="relative">
              <p className="inline-flex rounded-full bg-[#0071e3]/10 px-3 py-1 text-xs font-semibold text-[#0066cc]">{t('posKind')}</p>
              <h2 style={{ fontFamily: APPLE_FONT }} className="mt-4 text-4xl font-bold tracking-[-0.03em] text-[#1d1d1f] md:text-5xl">
                Luban POS
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-[#6e6e73]">{t('posBody')}</p>
              <ul className="mt-8 space-y-4">
                {features.map(({ icon: Icon, key, color }) => (
                  <li key={key} className="flex items-start gap-3.5 text-[15px] leading-relaxed text-[#1d1d1f]">
                    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-[9px] text-white shadow-sm" style={{ background: color }}>
                      <Icon size={16} aria-hidden />
                    </span>
                    <span className="pt-1">{t(key)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-9 flex flex-wrap items-center gap-4">
                <a
                  href="/demos/pos/index.html"
                  target="_blank"
                  rel="noopener"
                  data-cursor="hover"
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-6 py-3 text-[15px] font-medium text-white transition-all hover:bg-[#0077ed] hover:shadow-[0_6px_18px_rgba(0,113,227,0.35)] active:scale-[0.98]"
                >
                  {t('tryDemo')}
                  <ExternalLink size={16} aria-hidden />
                </a>
                <span className="text-xs text-[#86868b]">{t('demoNote')}</span>
              </div>
            </div>
            <div className="relative space-y-6">
              <a href="/demos/pos/index.html" target="_blank" rel="noopener" data-cursor="hover" className="group block">
                <div dir="ltr" className="overflow-hidden rounded-[14px] bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.12),0_24px_60px_-18px_rgba(0,0,0,0.35)] transition-transform duration-500 group-hover:-translate-y-1">
                  <div className="relative flex items-center gap-2 border-b border-black/[0.06] bg-[#f5f5f7] px-3.5 py-2.5">
                    <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
                    <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
                    <span className="h-3 w-3 rounded-full bg-[#28c840]" />
                    <span className="absolute inset-x-0 text-center text-xs font-medium text-[#6e6e73]">Luban Coffee &amp; Bakery</span>
                  </div>
                  <Image
                    src="/projects/pos.webp"
                    alt={t('posAlt')}
                    width={1200}
                    height={722}
                    sizes="(min-width: 1024px) 620px, 100vw"
                    className="h-auto w-full"
                  />
                </div>
              </a>
              <div className="rounded-[18px] bg-[#f5f5f7] p-5">
                <p className="text-sm font-semibold text-[#1d1d1f]">{t('tryHeading')}</p>
                <ul className="mt-3 space-y-2.5">
                  {tryRoles.map((k) => (
                    <li key={k} className="flex items-start gap-2.5 text-sm leading-relaxed text-[#424245]">
                      <span className="mt-0.5 flex h-[18px] w-[18px] flex-shrink-0 items-center justify-center rounded-full bg-[#34c759] text-white">
                        <Check size={11} strokeWidth={3} aria-hidden />
                      </span>
                      {t(k)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        </FadeUp>
      </section>

      {SHOWCASE.map((p, i) => (
        <ShowcaseProject key={p.key} t={t} k={p.key} demo={p.demo} name={p.name} flip={i % 2 === 0} />
      ))}

      <section className="border-t border-hairline bg-canvas-card px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/get-started?pillar=applications"
            data-cursor="hover"
            className="group flex items-center justify-between gap-6 rounded-xl border border-hairline bg-canvas p-6 transition-colors hover:border-teal/40"
          >
            <span>
              <span className="block text-lg font-semibold text-navy">{t('ctaTitle')}</span>
              <span className="mt-1 block text-sm text-ink-muted">{t('ctaBody')}</span>
            </span>
            <ArrowRight size={20} aria-hidden className="flex-shrink-0 text-teal-ink transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
          </Link>
        </div>
      </section>
    </main>
  );
}
