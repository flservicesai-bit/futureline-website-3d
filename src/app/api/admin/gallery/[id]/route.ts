import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { deleteGalleryImage, revalidateGalleryPages } from '@/lib/gallery';

const updateSchema = z.object({
  caption: z.string().trim().max(140).nullable().optional(),
  captionAr: z.string().trim().max(140).nullable().optional(),
  published: z.boolean().optional(),
  /** Swap places with the neighbour before (-1) or after (1). */
  move: z.union([z.literal(-1), z.literal(1)]).optional(),
});

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return session?.user.role === 'ADMIN';
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const parsed = updateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Check the fields' }, { status: 400 });
    const { move, caption, captionAr, published } = parsed.data;

    if (move) {
      const all = await prisma.galleryPhoto.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true } });
      const i = all.findIndex((p) => p.id === id);
      if (i === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const j = i + move;
      if (j >= 0 && j < all.length) {
        [all[i], all[j]] = [all[j], all[i]];
        await prisma.$transaction(all.map((p, k) => prisma.galleryPhoto.update({ where: { id: p.id }, data: { sortOrder: k } })));
      }
    }
    const data = {
      ...(published !== undefined ? { published } : {}),
      ...(caption !== undefined ? { caption: caption || null } : {}),
      ...(captionAr !== undefined ? { captionAr: captionAr || null } : {}),
    };
    if (Object.keys(data).length) await prisma.galleryPhoto.update({ where: { id }, data });
    revalidateGalleryPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[GALLERY] update failed:', error);
    return NextResponse.json({ error: 'Could not update the photo.' }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    const photo = await prisma.galleryPhoto.delete({ where: { id } });
    await deleteGalleryImage(photo.file);
    revalidateGalleryPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[GALLERY] delete failed:', error);
    return NextResponse.json({ error: 'Could not delete the photo.' }, { status: 500 });
  }
}
