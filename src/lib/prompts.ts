/**
 * The motion prompt library shown at /prompts (and linked from the motion
 * graphics course). Content lives in src/data/motion-prompts.json: edit that
 * file to add, remove or reword prompts. Prompts stay in English, since they
 * are pasted into Claude as they are; the page around them is translated.
 *
 * Plain functions with no server imports, so the client page can use them too.
 */
import data from '@/data/motion-prompts.json';

export type PromptFormat = '16:9' | '9:16' | '1:1';
export type RenderTarget = 'any' | 'html' | 'remotion' | 'hyperframes';

export type MotionPrompt = {
  id: string;
  title: string;
  category: string;
  format: PromptFormat;
  duration: number | null;
  loop: boolean;
  tags: string[];
  prompt: string;
};

export const PROMPT_CATEGORIES: string[] = data.categories.map((c) => c.id);
export const PROMPTS = data.prompts as MotionPrompt[];

/** Courses whose learners see a link to the library on their course page. */
export const PROMPT_LIBRARY_COURSES = ['motion-graphics-ai'];

/** One colour per category, used for the card thumbnail and its chip. */
export const CATEGORY_HUES: Record<string, string> = {
  'product-ui': 'hsl(222 90% 68%)',
  phone: 'hsl(36 92% 60%)',
  charts: 'hsl(150 55% 55%)',
  diagrams: 'hsl(195 78% 58%)',
  'kinetic-type': 'hsl(14 100% 58%)',
  shapes: 'hsl(50 92% 58%)',
  particles: 'hsl(300 70% 72%)',
  characters: 'hsl(95 62% 60%)',
  photos: 'hsl(335 80% 72%)',
  music: 'hsl(262 85% 76%)',
  code: 'hsl(172 58% 52%)',
};

export const FRAME_SIZE: Record<PromptFormat, [number, number]> = {
  '16:9': [1920, 1080],
  '9:16': [1080, 1920],
  '1:1': [1080, 1080],
};

export const RENDER_TARGETS: RenderTarget[] = ['any', 'html', 'remotion', 'hyperframes'];

/** Blanks look like [PRODUCT NAME], [COLOR 1], [WORD OR SHAPE]. */
const BLANK_RE = /\[([A-Z0-9][A-Z0-9 &'/-]*)\]/g;

export function blanksOf(text: string): string[] {
  return [...new Set([...text.matchAll(BLANK_RE)].map((m) => m[1]))];
}

/** The prompt split into plain text and blanks, for highlighting. */
export function promptParts(text: string): ({ text: string } | { blank: string })[] {
  const parts: ({ text: string } | { blank: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(BLANK_RE)) {
    if (m.index! > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ blank: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function fillPrompt(text: string, fills: Record<string, string>): string {
  return text.replace(BLANK_RE, (whole, name: string) => fills[name]?.trim() || whole);
}

/** The line added to a copied prompt for the chosen render tool. */
export function targetNote(p: MotionPrompt, target: RenderTarget): string {
  const [w, h] = FRAME_SIZE[p.format];
  const size = `${w}×${h}`;
  const length = p.duration ? `${p.duration} seconds` : 'the full length of the audio';
  switch (target) {
    case 'html':
      return `Build it as one self-contained HTML file at ${size}, using GSAP for the timeline (${length}), so it plays in a browser and can be screen-recorded or rendered to video.`;
    case 'remotion':
      return `Build it as a Remotion composition (React + TypeScript) at ${size}, 30fps, lasting ${length}, with all assets kept local.`;
    case 'hyperframes':
      return `Build it as a HyperFrames composition (HTML + CSS + GSAP) at ${size}, lasting ${length}, so I can render it to video with the hyperframes CLI.`;
    default:
      return '';
  }
}

export function copyText(p: MotionPrompt, fills: Record<string, string>, target: RenderTarget): string {
  const note = targetNote(p, target);
  return fillPrompt(p.prompt, fills) + (note ? `\n\n${note}` : '');
}

/** Small deterministic PRNG so thumbnails look varied but stay the same between renders. */
export function rng(seed: number) {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
