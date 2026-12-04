/**
 * YouTube links for the workshop videos. Plain functions with no server
 * imports, so the browser can use them too.
 */
const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The 11-character video id from any usual YouTube link (watch, youtu.be,
 * shorts, embed, live) or a bare id. Null when it isn't one.
 */
export function parseYouTubeId(input: string): string | null {
  const raw = input.trim();
  if (ID.test(raw)) return raw;
  let url: URL;
  try {
    url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = url.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/);
      id = m?.[2] ?? null;
    }
  }
  return id && ID.test(id) ? id : null;
}

/** img.youtube.com is the host next.config.js allows for next/image. */
export const thumbnailUrl = (id: string) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
export const embedUrl = (id: string) => `https://www.youtube.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
