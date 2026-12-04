import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, BarChart3, Boxes, Check, ExternalLink, Receipt, ShieldCheck, Users } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { metadataFor } from '@/lib/seo';
import { SectionEyebrow } from '@/components/ui/SectionEyebrow';
import { FadeUp } from '@/components/motion/FadeUp';

export const generateMetadata = metadataFor('projects', '/projects');

/** A small, static picture of the POS, using items and prices from the demo's seed data. */
function PosMock() {
  const tiles = [
    ['Flat White', '1.500', 'bg-amber-200/70'],
    ['Butter Croissant', '0.700', 'bg-orange-200/70'],
    ['Karak Chai', '0.500', 'bg-yellow-200/70'],
    ['Iced Spanish Latte', '1.800', 'bg-sky-200/70'],
    ['Date Cake', '1.100', 'bg-rose-200/70'],
    ['Cappuccino', '1.400', 'bg-stone-300/70'],
  ];
  return (
    <div dir="ltr" aria-hidden className="overflow-hidden rounded-xl border border-navy/10 bg-white text-left text-[11px] text-slate-700 shadow-[0_30px_60px_-25px_rgba(1,28,65,0.45)]">
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-red-300" />
        <span className="h-2 w-2 rounded-full bg-amber-300" />
        <span className="h-2 w-2 rounded-full bg-emerald-300" />
        <span className="ms-3 font-semibold text-slate-500">Luban POS · Register</span>
      </div>
      <div className="grid gap-3 p-3 sm:grid-cols-[1fr_150px]">
        <div className="grid grid-cols-3 gap-2">
          {tiles.map(([name, price, bg]) => (
            <div key={name} className={`min-w-0 break-words rounded-lg ${bg} p-2`}>
              <div className="font-semibold leading-tight text-slate-800">{name}</div>
              <div className="mt-3 tabular-nums text-slate-600">{price}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-col rounded-lg border border-slate-200 p-2">
          <div className="font-semibold text-slate-800">Order</div>
          {[
            ['2 × Flat White', '3.000'],
            ['1 × Butter Croissant', '0.700'],
            ['1 × Karak Chai', '0.500'],
          ].map(([l, p]) => (
            <div key={l} className="mt-1.5 flex justify-between">
              <span>{l}</span>
              <span className="tabular-nums">{p}</span>
            </div>
          ))}
          <div className="mt-auto border-t border-slate-200 pt-1.5">
            <div className="flex justify-between text-slate-500">
              <span>VAT 5% incl.</span>
              <span className="tabular-nums">0.200</span>
            </div>
            <div className="mt-0.5 flex justify-between font-bold text-slate-900">
              <span>Total OMR</span>
              <span className="tabular-nums">4.200</span>
            </div>
            <div className="mt-2 rounded-md bg-emerald-600 py-1.5 text-center font-semibold text-white">Charge</div>
          </div>
        </div>
      </div>
    </div>
  );
}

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
    { icon: Receipt, key: 'featSell' },
    { icon: Users, key: 'featRoles' },
    { icon: Boxes, key: 'featStock' },
    { icon: BarChart3, key: 'featReports' },
    { icon: ShieldCheck, key: 'featSafe' },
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
          <article className="mx-auto grid max-w-7xl gap-10 rounded-2xl border border-hairline bg-canvas-card p-6 md:p-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:items-center lg:gap-14">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-ink">{t('posKind')}</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-navy">Luban POS</h2>
              <p className="mt-4 text-base leading-relaxed text-ink-muted">{t('posBody')}</p>
              <ul className="mt-6 space-y-3">
                {features.map(({ icon: Icon, key }) => (
                  <li key={key} className="flex items-start gap-3 text-sm text-navy">
                    <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-teal/10 text-teal-ink">
                      <Icon size={15} aria-hidden />
                    </span>
                    <span className="leading-relaxed">{t(key)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="/demos/pos/index.html"
                  target="_blank"
                  rel="noopener"
                  data-cursor="hover"
                  className="inline-flex items-center gap-2 rounded-lg bg-navy px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-ink"
                >
                  {t('tryDemo')}
                  <ExternalLink size={16} aria-hidden />
                </a>
                <span className="text-xs text-ink-muted">{t('demoNote')}</span>
              </div>
            </div>
            <div className="space-y-5">
              <PosMock />
              <div className="rounded-xl border border-hairline bg-canvas p-5">
                <p className="text-sm font-semibold text-ink">{t('tryHeading')}</p>
                <ul className="mt-3 space-y-2">
                  {tryRoles.map((k) => (
                    <li key={k} className="flex items-start gap-2 text-sm text-ink-muted">
                      <Check size={15} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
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
