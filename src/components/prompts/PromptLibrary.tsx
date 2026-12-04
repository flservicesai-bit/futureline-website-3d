'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, ChevronLeft, ChevronRight, Copy, Link2, Search, Shuffle, X } from 'lucide-react';
import {
  CATEGORY_HUES,
  FRAME_SIZE,
  PROMPT_CATEGORIES,
  PROMPTS,
  RENDER_TARGETS,
  blanksOf,
  copyText,
  promptParts,
  targetNote,
  type MotionPrompt,
  type PromptFormat,
  type RenderTarget,
} from '@/lib/prompts';
import { PromptThumb } from './PromptThumb';
import './prompt-library.css';

const FORMATS: ('all' | PromptFormat)[] = ['all', '16:9', '9:16', '1:1'];
const STORE = { fills: 'fl.prompts.fills', target: 'fl.prompts.target' };

const INDEX = new Map(PROMPTS.map((p, i) => [p.id, i]));
const BLANKS = new Map(PROMPTS.map((p) => [p.id, blanksOf(p.prompt)]));
const SEARCH = new Map(PROMPTS.map((p) => [p.id, `${p.title} ${p.category} ${p.format} ${p.tags.join(' ')} ${p.prompt}`.toLowerCase()]));

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable: settings just won't persist
  }
}

async function toClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

function placeholderFor(name: string) {
  const n = name.toLowerCase();
  if (n.includes('color')) return 'e.g. #FF5B21 or deep teal';
  if (n.includes('photo') || n.includes('image')) return 'e.g. ./photos/';
  if (n.includes('audio')) return 'e.g. track.mp3';
  if (n.includes('bpm')) return 'e.g. 120';
  if (n.includes('year')) return 'e.g. 2020';
  if (n.includes('time')) return 'e.g. 3 hours';
  if (n.includes('name') || n.includes('company')) return 'e.g. FutureLine';
  return '…';
}

/** Prompt text with its [BLANKS] highlighted (or replaced by what the visitor typed). */
function Marked({ text, fills }: { text: string; fills?: Record<string, string> }) {
  return (
    <>
      {promptParts(text).map((part, i) => {
        if ('text' in part) return <span key={i}>{part.text}</span>;
        const val = fills?.[part.blank]?.trim();
        return val ? (
          <mark key={i} className="rounded bg-navy/[0.08] px-1 font-medium text-navy">
            {val}
          </mark>
        ) : (
          <mark key={i} className="rounded bg-teal/[0.14] px-1 font-medium text-teal-ink">
            [{part.blank}]
          </mark>
        );
      })}
    </>
  );
}

export function PromptLibrary() {
  const t = useTranslations('promptLibrary');
  const [cat, setCat] = useState('all');
  const [format, setFormat] = useState<'all' | PromptFormat>('all');
  const [query, setQuery] = useState('');
  const [fills, setFills] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<RenderTarget>('any');
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Saved fills and render choice are read after mount, so the server HTML matches.
  useEffect(() => {
    setFills(read(STORE.fills, {}));
    const saved = read<RenderTarget>(STORE.target, 'any');
    setTarget(RENDER_TARGETS.includes(saved) ? saved : 'any');
  }, []);

  const terms = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const matches = useCallback((p: MotionPrompt) => terms.every((w) => SEARCH.get(p.id)!.includes(w)), [terms]);
  const base = useMemo(() => PROMPTS.filter((p) => (format === 'all' || p.format === format) && matches(p)), [format, matches]);
  const visible = useMemo(() => base.filter((p) => cat === 'all' || p.category === cat), [base, cat]);
  const counts = useMemo(
    () => base.reduce<Record<string, number>>((acc, p) => ((acc[p.category] = (acc[p.category] || 0) + 1), acc), {}),
    [base],
  );

  const current = currentId ? PROMPTS.find((p) => p.id === currentId) ?? null : null;
  const lengthLabel = (p: MotionPrompt) =>
    !p.duration ? t('trackLength') : p.loop ? t('loopSeconds', { n: p.duration }) : t('seconds', { n: p.duration });
  const catLabel = (id: string) => t(`categories.${id}`);

  const showFlash = (key: string) => {
    setFlash(key);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };

  const open = useCallback((id: string, fromHash = false) => {
    if (!INDEX.has(id)) return;
    setCurrentId(id);
    if (!fromHash) history.replaceState(null, '', `#p/${id}`);
  }, []);

  const close = useCallback(() => {
    setCurrentId(null);
    if (location.hash.startsWith('#p/')) history.replaceState(null, '', location.pathname + location.search);
  }, []);

  // Deep links: /prompts#p/<id> opens that prompt.
  useEffect(() => {
    const fromHash = () => {
      const m = location.hash.match(/^#p\/([\w-]+)$/);
      if (m) open(m[1], true);
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [open]);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (current && !d.open) d.showModal();
    if (!current && d.open) d.close();
  }, [current]);

  // "/" jumps to search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || dialogRef.current?.open) return;
      const el = e.target as HTMLElement;
      if (el.closest('input, textarea, [contenteditable]')) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Thumbnails only animate while their card is on screen.
  useEffect(() => {
    const cards = gridRef.current?.querySelectorAll('.pl-card');
    if (!cards) return;
    if (!('IntersectionObserver' in window)) {
      cards.forEach((c) => c.classList.add('pl-inview'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.classList.toggle('pl-inview', e.isIntersecting)),
      { rootMargin: '120px 0px' },
    );
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, [visible]);

  const step = (dir: number) => {
    if (!current) return;
    const list = visible.includes(current) ? visible : PROMPTS;
    const i = list.indexOf(current);
    open(list[(i + dir + list.length) % list.length].id);
  };

  const setFill = (name: string, value: string) => {
    const next = { ...fills, [name]: value };
    setFills(next);
    write(STORE.fills, next);
  };
  const clearFills = () => {
    if (!current) return;
    const next = { ...fills };
    BLANKS.get(current.id)!.forEach((b) => delete next[b]);
    setFills(next);
    write(STORE.fills, next);
  };

  const copyPrompt = async (p: MotionPrompt, key: string) => {
    if (await toClipboard(copyText(p, fills, target))) showFlash(key);
    else showFlash('error');
  };
  const copyLink = async (p: MotionPrompt) => {
    if (await toClipboard(`${location.origin}${location.pathname}#p/${p.id}`)) showFlash('link');
    else showFlash('error');
  };

  const resetFilters = () => {
    setCat('all');
    setFormat('all');
    setQuery('');
  };

  const surprise = () => {
    const pool = visible.length ? visible : PROMPTS;
    open(pool[Math.floor(Math.random() * pool.length)].id);
  };

  const filtered = cat !== 'all' || format !== 'all' || query.trim() !== '';
  const listForPos = current && visible.includes(current) ? visible : PROMPTS;
  const blanks = current ? BLANKS.get(current.id)! : [];
  const note = current ? targetNote(current, target) : '';
  const words = current ? copyText(current, fills, target).split(/\s+/).filter(Boolean).length : 0;

  const chip = (active: boolean) =>
    `inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
      active ? 'border-teal bg-teal/20 text-ink' : 'border-transparent bg-canvas-card text-navy hover:border-teal'
    }`;

  return (
    <div className="pl-root">
      {/* Controls */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <label className="relative flex-1">
            <span className="sr-only">{t('searchLabel')}</span>
            <Search size={18} aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              autoComplete="off"
              spellCheck={false}
              className="fl-input !ps-10"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('formatsLabel')}>
            {FORMATS.map((f) => (
              <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} className={chip(format === f)}>
                <span dir="ltr">{f === 'all' ? t('allFormats') : f}</span>
              </button>
            ))}
            <button type="button" onClick={surprise} className={chip(false)} data-cursor="hover">
              <Shuffle size={15} aria-hidden />
              {t('surprise')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label={t('categoriesLabel')}>
          <button type="button" aria-pressed={cat === 'all'} onClick={() => setCat('all')} className={chip(cat === 'all')}>
            {t('all')}
            <small className="tabular-nums opacity-70">{base.length}</small>
          </button>
          {PROMPT_CATEGORIES.map((id) => {
            const n = counts[id] || 0;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={cat === id}
                disabled={n === 0 && cat !== id}
                onClick={() => setCat(cat === id ? 'all' : id)}
                className={chip(cat === id)}
              >
                <i aria-hidden className="h-2 w-2 rounded-sm" style={{ background: CATEGORY_HUES[id] }} />
                {catLabel(id)}
                <small className="tabular-nums opacity-70">{n}</small>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-6 text-sm text-ink-muted" aria-live="polite">
        {filtered ? t('showing', { count: visible.length, total: PROMPTS.length }) : t('showingAll', { total: PROMPTS.length })}
      </p>

      {/* Grid */}
      <div ref={gridRef} className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((p) => {
          const n = BLANKS.get(p.id)!.length;
          const key = `card:${p.id}`;
          return (
            <article
              key={p.id}
              className="pl-card group relative flex flex-col overflow-hidden rounded-xl border border-hairline bg-canvas-card transition duration-200 hover:-translate-y-0.5 hover:border-teal/40 hover:shadow-[0_12px_32px_-12px_rgba(1,28,65,0.18)] focus-within:border-teal/60"
            >
              <PromptThumb prompt={p} index={INDEX.get(p.id)!} />
              <div className="flex flex-1 flex-col px-5 pb-4 pt-4">
                <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                  <i aria-hidden className="h-2 w-2 rounded-sm" style={{ background: CATEGORY_HUES[p.category] }} />
                  {catLabel(p.category)}
                </p>
                <h3 className="mt-2 text-lg font-semibold leading-snug text-navy" dir="ltr">
                  <button type="button" onClick={() => open(p.id)} className="text-start after:absolute after:inset-0 after:content-['']" data-cursor="hover">
                    {p.title}
                  </button>
                </h3>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink-muted" dir="ltr">
                  <Marked text={p.prompt} />
                </p>
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <span className="text-xs text-ink-muted">{n ? t('blanksToFill', { count: n }) : t('readyToPaste')}</span>
                  <button
                    type="button"
                    onClick={() => copyPrompt(p, key)}
                    aria-label={t('copyNamed', { title: p.title })}
                    className="relative z-[1] inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5 text-xs font-semibold text-navy transition-colors hover:border-teal/50 hover:text-teal-ink"
                    data-cursor="hover"
                  >
                    {flash === key ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
                    {flash === key ? t('copied') : t('copy')}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {visible.length === 0 && (
        <div className="mt-6 rounded-xl border border-dashed border-hairline p-10 text-center">
          <p className="text-navy">{t('noMatch')}</p>
          <button type="button" onClick={resetFilters} className="mt-4 rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
            {t('clearFilters')}
          </button>
        </div>
      )}

      {/* Detail */}
      <dialog
        ref={dialogRef}
        aria-labelledby="pl-title"
        onClose={close}
        onClick={(e) => e.target === e.currentTarget && close()}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest('input')) return;
          if (e.key === 'ArrowRight') step(document.dir === 'rtl' ? -1 : 1);
          if (e.key === 'ArrowLeft') step(document.dir === 'rtl' ? 1 : -1);
        }}
        className="fl-light m-auto w-[min(1080px,calc(100vw-24px))] max-h-[calc(100dvh-24px)] overflow-hidden rounded-2xl border border-hairline bg-canvas p-0 text-ink shadow-2xl backdrop:bg-navy/50 backdrop:backdrop-blur-sm"
      >
        {current && (
          <div className="grid max-h-[calc(100dvh-24px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <aside className="hidden max-h-[calc(100dvh-24px)] flex-col gap-5 overflow-y-auto border-e border-hairline bg-canvas-card p-6 lg:flex">
              <PromptThumb prompt={current} index={INDEX.get(current.id)!} large />
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                {[
                  [t('specNo'), String(INDEX.get(current.id)! + 1).padStart(2, '0')],
                  [t('specFormat'), `${current.format} · ${FRAME_SIZE[current.format].join('×')}`],
                  [t('specLength'), lengthLabel(current)],
                  [t('specCategory'), catLabel(current.category)],
                  [t('specBlanks'), blanks.length ? String(blanks.length) : t('none')],
                ].map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-ink-muted">{k}</dt>
                    <dd className="font-medium text-navy">
                      <bdi>{v}</bdi>
                    </dd>
                  </div>
                ))}
              </dl>
              <ul className="flex flex-wrap gap-1.5" dir="ltr">
                {current.tags.map((tag) => (
                  <li key={tag} className="rounded-full border border-hairline px-2.5 py-0.5 text-xs text-ink-muted">
                    {tag}
                  </li>
                ))}
              </ul>
            </aside>

            <div className="flex max-h-[calc(100dvh-24px)] min-h-0 flex-col">
              <header className="flex items-start justify-between gap-4 border-b border-hairline px-6 py-5">
                <div>
                  <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted">
                    <i aria-hidden className="h-2 w-2 rounded-sm" style={{ background: CATEGORY_HUES[current.category] }} />
                    {catLabel(current.category)}
                  </p>
                  <h2 id="pl-title" className="mt-1.5 text-xl font-semibold text-navy md:text-2xl" dir="ltr">
                    {current.title}
                  </h2>
                </div>
                <button type="button" onClick={close} className="rounded-full p-2 text-ink-muted transition-colors hover:bg-navy/5 hover:text-navy" aria-label={t('close')}>
                  <X size={20} aria-hidden />
                </button>
              </header>

              <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
                {blanks.length > 0 && (
                  <section>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-navy">{t('fillBlanks')}</h3>
                      <button type="button" onClick={clearFills} className="text-xs font-medium text-teal-ink hover:underline">
                        {t('clearFills')}
                      </button>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {blanks.map((name) => (
                        <label key={name} className="block">
                          <span className="fl-label" dir="ltr">
                            [{name}]
                          </span>
                          <input
                            type="text"
                            value={fills[name] || ''}
                            onChange={(e) => setFill(name, e.target.value)}
                            placeholder={placeholderFor(name)}
                            autoComplete="off"
                            dir="auto"
                            className="fl-input"
                          />
                        </label>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-ink-muted">{t('fillsHint')}</p>
                  </section>
                )}

                <section>
                  <h3 className="text-sm font-semibold text-navy">{t('renderWith')}</h3>
                  <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label={t('renderWith')}>
                    {RENDER_TARGETS.map((id) => (
                      <label key={id} className={`${chip(target === id)} cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-teal`}>
                        <input
                          type="radio"
                          name="pl-target"
                          value={id}
                          checked={target === id}
                          onChange={() => {
                            setTarget(id);
                            write(STORE.target, id);
                          }}
                          className="sr-only"
                        />
                        {t(`targets.${id}`)}
                      </label>
                    ))}
                  </div>
                </section>

                <section>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-navy">{t('promptHeading')}</h3>
                    <span className="text-xs tabular-nums text-ink-muted">{t('words', { count: words })}</span>
                  </div>
                  <div dir="ltr" className="mt-3 whitespace-pre-wrap rounded-xl border border-hairline bg-canvas-card p-4 text-left text-[15px] leading-relaxed text-navy">
                    <Marked text={current.prompt} fills={fills} />
                    {note && (
                      <span className="mt-4 block border-t border-hairline pt-3 text-sm text-ink-muted">
                        <b className="me-1.5 font-semibold text-navy">Render note:</b>
                        {note}
                      </span>
                    )}
                  </div>
                </section>
              </div>

              <footer className="flex flex-wrap items-center gap-3 border-t border-hairline px-6 py-4">
                <button
                  type="button"
                  onClick={() => copyPrompt(current, 'dialog')}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-navy px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 sm:flex-none"
                  data-cursor="hover"
                >
                  {flash === 'dialog' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
                  {flash === 'dialog' ? t('copied') : t('copyPrompt')}
                </button>
                <button
                  type="button"
                  onClick={() => copyLink(current)}
                  className="inline-flex items-center gap-2 rounded-lg border border-hairline px-4 py-3 text-sm font-semibold text-navy transition-colors hover:border-teal/50"
                  data-cursor="hover"
                >
                  {flash === 'link' ? <Check size={16} aria-hidden /> : <Link2 size={16} aria-hidden />}
                  {flash === 'link' ? t('linkCopied') : t('copyLink')}
                </button>
                <div className="ms-auto flex items-center gap-2">
                  <button type="button" onClick={() => step(-1)} className="rounded-full border border-hairline p-2 text-navy hover:border-teal/50" aria-label={t('prev')}>
                    <ChevronLeft size={18} aria-hidden className="rtl:rotate-180" />
                  </button>
                  <span className="text-xs tabular-nums text-ink-muted" dir="ltr">
                    {String(listForPos.indexOf(current) + 1).padStart(2, '0')} / {String(listForPos.length).padStart(2, '0')}
                  </span>
                  <button type="button" onClick={() => step(1)} className="rounded-full border border-hairline p-2 text-navy hover:border-teal/50" aria-label={t('next')}>
                    <ChevronRight size={18} aria-hidden className="rtl:rotate-180" />
                  </button>
                </div>
                {flash === 'error' && (
                  <p role="alert" className="w-full text-sm text-red-600">
                    {t('copyFailed')}
                  </p>
                )}
              </footer>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
