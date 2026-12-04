import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { revalidateWorkshopPages } from '@/lib/workshop-videos';

const updateSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  titleAr: z.string().trim().max(120).nullable().optional(),
  published: z.boolean().optional(),
  /** Swap places with the neighbour above (-1) or below (1). */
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
    const { move, titleAr, ...rest } = parsed.data;

    if (move) {
      const all = await prisma.workshopVideo.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true } });
      const i = all.findIndex((v) => v.id === id);
      const j = i + move;
      if (i === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (j >= 0 && j < all.length) {
        [all[i], all[j]] = [all[j], all[i]];
        await prisma.$transaction(all.map((v, k) => prisma.workshopVideo.update({ where: { id: v.id }, data: { sortOrder: k } })));
      }
    }
    if (Object.keys(rest).length || titleAr !== undefined) {
      await prisma.workshopVideo.update({
        where: { id },
        data: { ...rest, ...(titleAr !== undefined ? { titleAr: titleAr || null } : {}) },
      });
    }
    revalidateWorkshopPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[WORKSHOP-VIDEOS] update failed:', error);
    return NextResponse.json({ error: 'Could not update the video.' }, { status: 500 });
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { id } = await params;
    await prisma.workshopVideo.delete({ where: { id } });
    revalidateWorkshopPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[WORKSHOP-VIDEOS] delete failed:', error);
    return NextResponse.json({ error: 'Could not delete the video.' }, { status: 500 });
  }
}
