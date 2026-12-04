import { getLocale, getTranslations } from 'next-intl/server';
import { getGalleryPhotos, type GalleryCard } from '@/lib/gallery';

/**
 * The always-moving strip of workshop and course photos under the home hero
 * (Admin > Banner Photos). Pure CSS: the photo list is drawn twice and slid
 * left by half its width, so the loop has no seam. It pauses on hover, and
 * under reduced motion it stands still and scrolls by hand instead. Renders
 * nothing until at least one photo is published.
 */

// Enough cards per lap to fill a wide screen even with only a few photos.
const MIN_PER_LAP = 10;
const SECONDS_PER_CARD = 5;

export async function PhotoBanner() {
  const locale = await getLocale();
  const photos = await getGalleryPhotos(locale);
  if (!photos.length) return null;
  const t = await getTranslations('photoBanner');

  const lap: GalleryCard[] = [];
  while (lap.length < Math.max(MIN_PER_LAP, photos.length)) lap.push(...photos);

  const card = (p: GalleryCard, key: string, hidden: boolean) => (
    <li key={key} className="shrink-0 pr-4 md:pr-6" aria-hidden={hidden || undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={p.src}
        alt={hidden ? '' : p.alt}
        width={p.width}
        height={p.height}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="h-44 w-auto rounded-2xl object-cover shadow-[0_10px_30px_-12px_rgba(3,11,22,0.35)] ring-1 ring-black/5 md:h-60"
        style={{ aspectRatio: `${p.width} / ${p.height}` }}
      />
    </li>
  );

  return (
    <section aria-label={t('label')} className="relative bg-canvas py-12 md:py-16">
      <p className="mb-6 px-6 text-center font-display text-sm font-semibold uppercase tracking-[0.3em] text-teal-ink">{t('eyebrow')}</p>
      <div
        dir="ltr"
        className="group overflow-hidden motion-reduce:overflow-x-auto"
        style={{
          maskImage: 'linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)',
          WebkitMaskImage: 'linear-gradient(to right, transparent, #000 6%, #000 94%, transparent)',
        }}
      >
        <ul
          className="flex w-max motion-safe:animate-marquee-left group-hover:[animation-play-state:paused]"
          style={{ animationDuration: `${lap.length * SECONDS_PER_CARD}s` }}
        >
          {lap.map((p, i) => card(p, `a${i}`, i >= photos.length))}
          {lap.map((p, i) => card(p, `b${i}`, true))}
        </ul>
      </div>
    </section>
  );
}
