import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { routing } from '@/i18n/routing';

/** What the public pages need to show one workshop video. */
export type WorkshopVideoCard = { id: string; youtubeId: string; title: string };

/** Published videos in the admin's order, titled for the page's language. Empty if the database can't be reached. */
export async function getWorkshopVideos(locale: string): Promise<WorkshopVideoCard[]> {
  try {
    const rows = await prisma.workshopVideo.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, youtubeId: true, title: true, titleAr: true },
      take: 24,
    });
    return rows.map((r) => ({ id: r.id, youtubeId: r.youtubeId, title: (locale === 'ar' && r.titleAr?.trim()) || r.title }));
  } catch {
    return [];
  }
}

/** Pages that show the floating workshop videos; called after every admin change. */
export function revalidateWorkshopPages() {
  for (const l of routing.locales) {
    revalidatePath(`/${l}`);
    revalidatePath(`/${l}/courses`);
  }
}
