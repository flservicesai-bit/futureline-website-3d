'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { ExternalLink, Play, X } from 'lucide-react';
import { embedUrl, thumbnailUrl, watchUrl } from '@/lib/youtube';
import type { WorkshopVideoCard } from '@/lib/workshop-videos';

const TAU = Math.PI * 2;
/** One full turn every 48 seconds. */
const SPEED = TAU / 48;

/**
 * Workshop videos floating on a tilted orbit in front of the page: cards
 * circle in 3D, the far ones dim and soften, and each one bobs on its own
 * rhythm. Drag to spin; hover or focus pauses it and focus swings that card
 * to the front. Clicking plays the video in a dialog. With reduced motion
 * the cards sit still in a row.
 */
export function WorkshopOrbit({ videos }: { videos: WorkshopVideoCard[] }) {
  const t = useTranslations('workshops');
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [playing, setPlaying] = useState<WorkshopVideoCard | null>(null);
  const [still, setStill] = useState(false);

  // Motion state lives in refs: the animation writes styles directly, no re-renders.
  const angle = useRef(0);
  const velocity = useRef(0);
  const target = useRef<number | null>(null);
  const paused = useRef(false);
  const visible = useRef(true);
  const drag = useRef<{ x: number; a: number; t: number; moved: boolean } | null>(null);

  const n = videos.length;
  const step = n ? TAU / n : 0;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setStill(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const layout = useCallback(
    (time: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const rx = n === 1 ? 0 : Math.min(w * 0.36, 460);
      const rz = n === 1 ? 0 : Math.min(w * 0.42, 440);
      // Tilt: cards at the back ride higher, so they peek out above the front ones.
      const ry = n === 1 ? 0 : Math.min(h * 0.24, 130);
      cardRefs.current.forEach((el, i) => {
        if (!el) return;
        const a = angle.current + i * step;
        const depth = (Math.cos(a) + 1) / 2; // 1 at the front, 0 at the back
        const x = Math.sin(a) * rx;
        const z = (Math.cos(a) - 1) * rz;
        const bob = Math.sin(time / 1000 + i * 1.7) * 10;
        const y = (depth - 0.5) * ry + bob;
        const tilt = Math.sin(a) * -18;
        el.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateY(${tilt.toFixed(1)}deg)`;
        el.style.opacity = (0.32 + depth * 0.68).toFixed(3);
        el.style.filter = depth > 0.92 ? 'none' : `blur(${((1 - depth) * 3).toFixed(2)}px) saturate(${(0.6 + depth * 0.4).toFixed(2)})`;
        el.style.zIndex = String(Math.round(depth * 100));
      });
    },
    [n, step],
  );

  // The loop: steady spin, drag inertia, and easing toward a focused card.
  useEffect(() => {
    if (still || !n) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (visible.current && !document.hidden) {
        if (target.current !== null) {
          const diff = target.current - angle.current;
          angle.current += diff * Math.min(1, dt * 6);
          if (Math.abs(diff) < 0.001) target.current = null;
        } else if (!drag.current) {
          angle.current += velocity.current * dt + (paused.current ? 0 : SPEED * dt * (document.dir === 'rtl' ? 1 : -1));
          velocity.current *= Math.pow(0.04, dt);
        }
        layout(now);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const io = new IntersectionObserver(([e]) => (visible.current = e.isIntersecting), { rootMargin: '100px' });
    if (stageRef.current) io.observe(stageRef.current);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [still, n, layout]);

  /** Swing card i to the front by the shortest way round. */
  const bringToFront = (i: number) => {
    if (still) return;
    const want = -i * step;
    let diff = (want - angle.current) % TAU;
    if (diff > Math.PI) diff -= TAU;
    if (diff < -Math.PI) diff += TAU;
    target.current = angle.current + diff;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (still || e.button !== 0) return;
    drag.current = { x: e.clientX, a: angle.current, t: performance.now(), moved: false };
    target.current = null;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    if (!d.moved) return;
    const w = stageRef.current?.clientWidth || 800;
    const next = d.a + (dx / w) * Math.PI * 1.4;
    const now = performance.now();
    velocity.current = ((next - angle.current) / Math.max(now - d.t, 1)) * 1000 * 0.6;
    d.t = now;
    angle.current = next;
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      // Swallow the click that ends a drag so it doesn't open a video.
      const el = e.currentTarget as HTMLElement;
      const block = (ev: Event) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      el.addEventListener('click', block, { capture: true, once: true });
      setTimeout(() => el.removeEventListener('click', block, { capture: true }), 0);
    }
  };

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (playing && !d.open) d.showModal();
    if (!playing && d.open) d.close();
  }, [playing]);

  if (!n) return null;

  const card = (v: WorkshopVideoCard, i: number) => (
    <button
      type="button"
      onClick={() => setPlaying(v)}
      onFocus={() => {
        paused.current = true;
        bringToFront(i);
      }}
      onBlur={() => (paused.current = false)}
      aria-label={t('play', { title: v.title })}
      data-cursor="hover"
      className="group block w-full overflow-hidden rounded-2xl border border-white/15 bg-navy text-start shadow-[0_30px_60px_-20px_rgba(0,0,0,0.65)] outline-none ring-teal transition-[box-shadow] focus-visible:ring-2"
    >
      <span className="relative block aspect-video overflow-hidden">
        <Image
          src={thumbnailUrl(v.youtubeId)}
          alt=""
          fill
          sizes="(max-width: 768px) 70vw, 340px"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
          draggable={false}
        />
        <span className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-navy shadow-lg transition-transform duration-300 group-hover:scale-110">
            <Play size={22} className="translate-x-0.5 fill-current" aria-hidden />
          </span>
        </span>
        <span className="absolute inset-x-0 bottom-0 line-clamp-2 p-4 text-sm font-semibold leading-snug text-white" dir="auto">
          {v.title}
        </span>
      </span>
    </button>
  );

  return (
    <>
      {still ? (
        <ul className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-8">
          {videos.map((v, i) => (
            <li key={v.id}>{card(v, i)}</li>
          ))}
        </ul>
      ) : (
        <div
          ref={stageRef}
          className="relative mx-auto h-[360px] max-w-7xl touch-pan-y select-none sm:h-[440px] md:h-[520px]"
          style={{ perspective: '1400px', perspectiveOrigin: '50% 35%' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onMouseEnter={() => (paused.current = true)}
          onMouseLeave={() => (paused.current = false)}
        >
          {/* Glow and orbit line behind the cards */}
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[80%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-teal/10 blur-3xl" />
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[58%] h-[46%] w-[76%] -translate-x-1/2 -translate-y-1/2 rounded-[50%] border border-white/10"
            style={{ transform: 'translate(-50%, -50%) rotateX(72deg)' }}
          />
          <ul className="pointer-events-none absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
            {videos.map((v, i) => (
              <li
                key={v.id}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className="pointer-events-auto absolute left-1/2 top-1/2 w-[68vw] max-w-[340px] will-change-transform sm:w-[300px] md:w-[340px]"
                style={{ transform: 'translate(-50%, -50%)', transformStyle: 'preserve-3d' }}
              >
                {card(v, i)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <dialog
        ref={dialogRef}
        onClose={() => setPlaying(null)}
        onClick={(e) => e.target === e.currentTarget && setPlaying(null)}
        aria-label={playing?.title}
        className="m-auto w-[min(1100px,calc(100vw-24px))] overflow-hidden rounded-2xl bg-black p-0 shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm"
      >
        {playing && (
          <div>
            <div className="flex items-center justify-between gap-4 bg-navy px-4 py-3 text-white">
              <p className="line-clamp-1 text-sm font-semibold" dir="auto">
                {playing.title}
              </p>
              <div className="flex flex-shrink-0 items-center gap-1">
                <a
                  href={watchUrl(playing.youtubeId)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink size={14} aria-hidden />
                  {t('youtube')}
                </a>
                <button type="button" onClick={() => setPlaying(null)} aria-label={t('close')} className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white">
                  <X size={18} aria-hidden />
                </button>
              </div>
            </div>
            <div className="relative aspect-video">
              <iframe
                src={embedUrl(playing.youtubeId)}
                title={playing.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 h-full w-full"
              />
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
