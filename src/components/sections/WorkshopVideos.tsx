import { getLocale, getTranslations } from 'next-intl/server';
import { getWorkshopVideos } from '@/lib/workshop-videos';
import { WorkshopOrbit } from './WorkshopOrbit';

/**
 * "Inside our workshops": the YouTube videos from Admin > Workshop Videos,
 * floating on an orbit. Renders nothing until at least one is published.
 */
export async function WorkshopVideos({ className = '' }: { className?: string }) {
  const locale = await getLocale();
  const videos = await getWorkshopVideos(locale);
  if (!videos.length) return null;
  const t = await getTranslations('workshops');
  return (
    <section id="workshops" aria-labelledby="workshops-heading" className={`relative overflow-hidden bg-canvas py-20 md:py-28 ${className}`}>
      <div className="mx-auto mb-6 max-w-2xl px-6 text-center md:mb-2">
        <p className="mb-3 font-display text-sm font-semibold uppercase tracking-[0.3em] text-teal-ink">{t('eyebrow')}</p>
        <h2 id="workshops-heading" className="mb-4 font-display text-4xl font-bold tracking-tight text-navy md:text-5xl">
          {t('heading')}
        </h2>
        <p className="text-lg text-ink-muted">{t('lede')}</p>
      </div>
      <WorkshopOrbit videos={videos} />
      <p className="mt-2 text-center text-xs text-ink-muted">{t('hint')}</p>
    </section>
  );
}
