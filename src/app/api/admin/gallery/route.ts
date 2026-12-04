import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { deleteGalleryImage, gallerySrc, revalidateGalleryPages, saveGalleryImage } from '@/lib/gallery';

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return session?.user.role === 'ADMIN';
}

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const photos = await prisma.galleryPhoto.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  return NextResponse.json(photos.map((p) => ({ ...p, src: gallerySrc(p.file) })));
}

/** One photo per request (multipart, field "file"); the admin page sends several in turn. */
export async function POST(req: Request) {
  let saved: string | null = null;
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File)) return NextResponse.json({ error: 'No photo in the request.' }, { status: 400 });

    const result = await saveGalleryImage(Buffer.from(await file.arrayBuffer()));
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });
    saved = result.file;

    const caption = String(form?.get('caption') ?? '').trim().slice(0, 140) || null;
    const captionAr = String(form?.get('captionAr') ?? '').trim().slice(0, 140) || null;
    const last = await prisma.galleryPhoto.aggregate({ _max: { sortOrder: true } });
    const photo = await prisma.galleryPhoto.create({
      data: { ...result, caption, captionAr, sortOrder: (last._max.sortOrder ?? -1) + 1 },
    });
    revalidateGalleryPages();
    return NextResponse.json({ ...photo, src: gallerySrc(photo.file), originalBytes: file.size });
  } catch (error) {
    if (saved) await deleteGalleryImage(saved);
    console.error('[GALLERY] upload failed:', error);
    return NextResponse.json({ error: 'Could not save the photo.' }, { status: 500 });
  }
}
