import { getTranslations } from 'next-intl/server';
import { ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { metadataFor } from '@/lib/seo';
import { PROMPTS } from '@/lib/prompts';
import { SectionEyebrow } from '@/components/ui/SectionEyebrow';
import { PromptLibrary } from '@/components/prompts/PromptLibrary';

export const generateMetadata = metadataFor('prompts', '/prompts');

/** Free motion prompt library: copy-ready prompts for making motion videos with Claude. */
export default async function PromptsPage() {
  const t = await getTranslations('promptLibrary');

  return (
    <main className="fl-light relative bg-canvas text-ink">
      <section className="px-4 pt-16 pb-10 sm:px-6 md:pt-24 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <SectionEyebrow>{t('eyebrow', { count: PROMPTS.length })}</SectionEyebrow>
          <h1 className="mt-3 max-w-3xl text-4xl font-semibold tracking-tight text-navy md:text-5xl">{t('heading')}</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-muted md:text-lg">{t('lede')}</p>
          <ol className="mt-8 grid max-w-3xl gap-3 sm:grid-cols-3">
            {(['step1', 'step2', 'step3'] as const).map((k, i) => (
              <li key={k} className="flex items-center gap-3 rounded-xl border border-hairline bg-canvas-card px-4 py-3 text-sm font-medium text-navy">
                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-teal/10 text-xs font-semibold tabular-nums text-teal-ink">
                  {i + 1}
                </span>
                {t(k)}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-ink-muted">{t('englishNote')}</p>
        </div>
      </section>

      <section id="library" className="px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <PromptLibrary />
        </div>
      </section>

      <section className="border-t border-hairline bg-canvas-card px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/courses/motion-graphics-ai"
            data-cursor="hover"
            className="group flex items-center justify-between gap-6 rounded-xl border border-hairline bg-canvas p-6 transition-colors hover:border-teal/40"
          >
            <span>
              <span className="block text-lg font-semibold text-navy">{t('courseTitle')}</span>
              <span className="mt-1 block text-sm text-ink-muted">{t('courseBody')}</span>
            </span>
            <ArrowRight size={20} aria-hidden className="flex-shrink-0 text-teal-ink transition-transform group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
          </Link>
        </div>
      </section>
    </main>
  );
}
