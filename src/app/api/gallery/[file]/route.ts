import { readGalleryImage } from '@/lib/gallery';

/**
 * Serves a banner photo stored by Admin > Banner Photos. File names are
 * random and never reused, so browsers may cache them for a year.
 */
export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const bytes = await readGalleryImage(file);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Content-Length': String(bytes.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
