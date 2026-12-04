import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { parseYouTubeId } from '@/lib/youtube';
import { revalidateWorkshopPages } from '@/lib/workshop-videos';

async function isAdmin() {
  const session = await getServerSession(authOptions);
  return session?.user.role === 'ADMIN';
}

const createSchema = z.object({
  url: z.string().trim().min(1, 'Paste a YouTube link').max(300),
  title: z.string().trim().min(1, 'Add a title').max(120),
  titleAr: z.string().trim().max(120).optional().nullable(),
});

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const videos = await prisma.workshopVideo.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  return NextResponse.json(videos);
}

export async function POST(req: Request) {
  try {
    if (!(await isAdmin())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Check the fields' }, { status: 400 });
    const youtubeId = parseYouTubeId(parsed.data.url);
    if (!youtubeId) return NextResponse.json({ error: "That isn't a YouTube video link." }, { status: 400 });
    if (await prisma.workshopVideo.findUnique({ where: { youtubeId }, select: { id: true } })) {
      return NextResponse.json({ error: 'That video is already in the list.' }, { status: 409 });
    }
    const last = await prisma.workshopVideo.aggregate({ _max: { sortOrder: true } });
    const video = await prisma.workshopVideo.create({
      data: {
        youtubeId,
        title: parsed.data.title,
        titleAr: parsed.data.titleAr || null,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
    });
    revalidateWorkshopPages();
    return NextResponse.json(video);
  } catch (error) {
    console.error('[WORKSHOP-VIDEOS] create failed:', error);
    return NextResponse.json({ error: 'Could not save the video.' }, { status: 500 });
  }
}
