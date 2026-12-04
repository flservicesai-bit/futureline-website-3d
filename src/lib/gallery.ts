import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { revalidatePath } from 'next/cache';
import sharp from 'sharp';
import { prisma } from '@/lib/prisma';
import { routing } from '@/i18n/routing';

/**
 * Photos for the moving banner under the home hero (Admin > Banner Photos).
 *
 * Every upload is shrunk before it is stored: turned upright, metadata
 * stripped, resized to at most 560px tall (twice the banner's tallest card,
 * for sharp phone screens) and 1000px wide, and saved as WebP. A 5 MB phone
 * photo ends up around 40-90 KB. Only the small copy is kept.
 *
 * The files live outside public/ (Next only serves files that existed at
 * build time) and are served by /api/gallery/<file>. The folder survives
 * deploys because /private is git-ignored; set GALLERY_DIR to move it. These
 * are the only copies on the server: back them up.
 */
export function galleryDir() {
  return process.env.GALLERY_DIR || join(process.cwd(), 'private', 'gallery');
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const GALLERY_FILE = /^[0-9a-f-]{36}\.webp$/;
const MAX_HEIGHT = 560;
const MAX_WIDTH = 1000;

export type GalleryCard = { id: string; src: string; width: number; height: number; alt: string };

export const gallerySrc = (file: string) => `/api/gallery/${file}`;

/** Compresses an uploaded image and stores it. */
export async function saveGalleryImage(bytes: Buffer) {
  if (!bytes.length) return { error: 'The file is empty.' } as const;
  if (bytes.length > MAX_UPLOAD_BYTES) return { error: `File too large. Max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` } as const;
  let out: { data: Buffer; info: sharp.OutputInfo };
  try {
    out = await sharp(bytes, { limitInputPixels: 60_000_000, failOn: 'error' })
      .rotate()
      .resize({ height: MAX_HEIGHT, width: MAX_WIDTH, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72, effort: 5 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    return { error: "That file isn't a photo we can read. Use JPG, PNG or WebP." } as const;
  }
  const file = `${randomUUID()}.webp`;
  await mkdir(galleryDir(), { recursive: true });
  await writeFile(join(galleryDir(), file), out.data, { flag: 'wx' });
  return { file, width: out.info.width, height: out.info.height, bytes: out.data.length } as const;
}

export async function readGalleryImage(file: string): Promise<Buffer | null> {
  if (!GALLERY_FILE.test(file)) return null;
  try {
    return await readFile(join(galleryDir(), file));
  } catch {
    return null;
  }
}

export async function deleteGalleryImage(file: string) {
  if (!GALLERY_FILE.test(file)) return;
  await unlink(join(galleryDir(), file)).catch(() => {});
}

/** Published photos in the admin's order. Empty if the database can't be reached. */
export async function getGalleryPhotos(locale: string): Promise<GalleryCard[]> {
  try {
    const rows = await prisma.galleryPhoto.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, file: true, width: true, height: true, caption: true, captionAr: true },
      take: 40,
    });
    return rows.map((r) => ({
      id: r.id,
      src: gallerySrc(r.file),
      width: r.width,
      height: r.height,
      alt: (locale === 'ar' && r.captionAr?.trim()) || r.caption?.trim() || '',
    }));
  } catch {
    return [];
  }
}

/** The home pages show the banner; called after every admin change. */
export function revalidateGalleryPages() {
  for (const l of routing.locales) revalidatePath(`/${l}`);
}
