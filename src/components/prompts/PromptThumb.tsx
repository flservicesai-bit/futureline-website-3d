import type { CSSProperties } from 'react';
import { CATEGORY_HUES, rng, type MotionPrompt } from '@/lib/prompts';

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** The looping CSS motif for a prompt's category (styles in prompt-library.css). */
function Motif({ category, seed }: { category: string; seed: number }) {
  const r = rng(seed * 7919 + 13);
  const style: Vars = { '--d': `${(-(seed * 0.73) % 4).toFixed(2)}s` };
  switch (category) {
    case 'product-ui':
      return (
        <div className="m m-ui" style={style}>
          <i className="ui-side" />
          <i className="ui-k k1" />
          <i className="ui-k k2" />
          <i className="ui-k k3" />
          <svg viewBox="0 0 100 40" preserveAspectRatio="none">
            <path pathLength={100} d="M0 36 L14 29 L28 31 L42 19 L56 23 L70 11 L84 14 L100 3" />
          </svg>
        </div>
      );
    case 'phone':
      return (
        <div className="m m-phone" style={style}>
          <div className="ph">
            <div className="rows">
              {Array.from({ length: 12 }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          </div>
        </div>
      );
    case 'charts':
      return (
        <div className="m m-bars" style={style}>
          {Array.from({ length: 7 }, (_, i) => {
            const a = (0.2 + r() * 0.75).toFixed(2);
            const b = (0.2 + r() * 0.8).toFixed(2);
            return <i key={i} style={{ '--a': a, '--b': b, '--o': i } as Vars} />;
          })}
        </div>
      );
    case 'diagrams':
      return (
        <div className="m m-dia" style={style}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M20 28 L50 72 L80 28" />
          </svg>
          <i className="n n1" />
          <i className="n n2" />
          <i className="n n3" />
          <i className="pkt" />
        </div>
      );
    case 'kinetic-type': {
      const words = ['Move', 'Type', 'Loop', 'Slam', 'Wave'];
      return (
        <div className="m m-type" style={style}>
          {[...words[seed % words.length]].map((ch, i) => (
            <span key={i} style={{ '--i': i } as Vars}>
              {ch}
            </span>
          ))}
        </div>
      );
    }
    case 'shapes':
      return (
        <div className="m m-shp" style={style}>
          <i className="s1" />
          <i className="s2" />
          <i className="s3" />
        </div>
      );
    case 'particles':
      return (
        <div className="m m-pts" style={style}>
          {Array.from({ length: 16 }, (_, i) => {
            const v: Vars = {
              '--x': `${(4 + r() * 92).toFixed(1)}%`,
              '--s': `${(1.4 + r() * 3).toFixed(1)}cqmin`,
              '--t': `${(2.6 + r() * 2.6).toFixed(2)}s`,
              '--dl': `${(-r() * 5).toFixed(2)}s`,
              '--dx': `${((r() - 0.5) * 30).toFixed(1)}cqmin`,
            };
            return <i key={i} style={v} />;
          })}
        </div>
      );
    case 'characters':
      return (
        <div className="m m-char" style={style}>
          <i className="shadow" />
          <div className="blob">
            <i className="eye l" />
            <i className="eye r" />
            <i className="mouth" />
          </div>
        </div>
      );
    case 'photos':
      return (
        <div className="m m-photo" style={style}>
          <div className="print back">
            <div className="scene" />
          </div>
          <div className="print">
            <div className="scene">
              <div className="kb">
                <i className="sun" />
                <i className="mt1" />
                <i className="mt2" />
              </div>
            </div>
          </div>
        </div>
      );
    case 'music':
      return (
        <div className="m m-eq" style={style}>
          {Array.from({ length: 13 }, (_, i) => {
            const mid = 1 - Math.abs(i - 6) / 7;
            const v: Vars = {
              '--a': (0.12 + r() * 0.2).toFixed(2),
              '--b': (0.35 + mid * 0.55 + r() * 0.1).toFixed(2),
              '--t': `${(0.55 + r() * 0.6).toFixed(2)}s`,
              '--dl': `${(-r()).toFixed(2)}s`,
            };
            return <i key={i} style={v} />;
          })}
        </div>
      );
    case 'code':
      return (
        <div className="m m-code" style={style}>
          {[0, 1, 2, 2, 1, 2, 0].map((ind, k) => (
            <i key={k} style={{ '--w': `${(28 + r() * 46).toFixed(0)}%`, '--in': ind, '--k': k } as Vars} />
          ))}
          <b style={{ '--in': 1 } as Vars} />
        </div>
      );
    default:
      return null;
  }
}

/** Dark "screen" tile with the prompt's frame shape and its category motif. */
export function PromptThumb({ prompt, index, large = false }: { prompt: MotionPrompt; index: number; large?: boolean }) {
  // Decorative, like a camera readout, so it stays in one script in both languages.
  const length = prompt.duration ? `${prompt.duration}s${prompt.loop ? ' loop' : ''}` : 'track';
  return (
    <div
      className={`pl-thumb ${large ? 'rounded-xl' : ''}`}
      style={{ '--c': CATEGORY_HUES[prompt.category] } as Vars}
      dir="ltr"
      aria-hidden
    >
      <div className="pl-thumb-meta font-mono">
        <span>No.{String(index + 1).padStart(2, '0')}</span>
        <span>
          {prompt.format} · {length}
        </span>
      </div>
      <div className="pl-frame" data-format={prompt.format}>
        <Motif category={prompt.category} seed={index + 1} />
      </div>
    </div>
  );
}
