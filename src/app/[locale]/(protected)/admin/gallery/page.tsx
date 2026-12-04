'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, ImagePlus, Save, Trash2 } from 'lucide-react';
import { fetchList } from '@/lib/fetch-list';

type Photo = {
  id: string;
  src: string;
  width: number;
  height: number;
  bytes: number;
  caption: string | null;
  captionAr: string | null;
  published: boolean;
};

const input =
  'w-full bg-canvas border border-hairline rounded-md px-2 py-1.5 text-xs text-navy placeholder:text-ink-muted focus:outline-none focus:border-teal-500/50';

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Admin > Banner Photos: workshop and course photos for the moving banner under the home hero. */
export default function AdminGalleryPage() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [edits, setEdits] = useState<Record<string, { caption: string; captionAr: string }>>({});
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [report, setReport] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = async () => setPhotos(await fetchList('/api/admin/gallery'));
  useEffect(() => {
    load();
  }, []);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    const lines: string[] = [];
    setReport([]);
    setProgress({ done: 0, total: list.length });
    for (const [i, f] of list.entries()) {
      const body = new FormData();
      body.append('file', f);
      const res = await fetch('/api/admin/gallery', { method: 'POST', body }).catch(() => null);
      const data = await res?.json().catch(() => ({}));
      lines.push(res?.ok ? `${f.name}: ${kb(f.size)} → ${kb(data.bytes)}` : `${f.name}: ${data?.error || 'upload failed'}`);
      setProgress({ done: i + 1, total: list.length });
      setReport([...lines]);
    }
    setProgress(null);
    if (fileInput.current) fileInput.current.value = '';
    load();
  };

  const update = async (id: string, body: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/gallery/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res?.ok) alert('Could not update the photo. Please try again.');
    load();
  };

  const remove = async (p: Photo) => {
    if (!confirm('Delete this photo from the website? This cannot be undone.')) return;
    await fetch(`/api/admin/gallery/${p.id}`, { method: 'DELETE' });
    load();
  };

  const saveCaptions = async (p: Photo) => {
    const e = edits[p.id];
    if (!e) return;
    await update(p.id, { caption: e.caption, captionAr: e.captionAr });
    setEdits(({ [p.id]: _, ...rest }) => rest);
  };

  const live = photos.filter((p) => p.published).length;
  const total = photos.reduce((s, p) => s + p.bytes, 0);

  return (
    <div>
      <h1 className="mb-2 text-2xl font-black tracking-tight text-navy">Banner Photos</h1>
      <p className="mb-8 max-w-2xl text-sm text-ink-muted">
        Photos from our workshops and courses. Published ones scroll in the moving banner under the home page hero, in this order. The
        banner stays hidden until at least one is published. Every photo is compressed on upload, so you can send them straight from your
        phone.{' '}
        {photos.length > 0 && (
          <strong className="text-navy">
            {live} of {photos.length} on the site · {kb(total)} in total.
          </strong>
        )}
      </p>

      <div className="mb-10 rounded-xl border border-hairline bg-canvas-card p-6">
        <h2 className="mb-1 font-bold text-navy">Add photos</h2>
        <p className="mb-4 text-xs text-ink-muted">JPG, PNG or WebP, up to 20 MB each. You can pick several at once.</p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => upload(e.target.files)}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={!!progress}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <ImagePlus size={16} /> {progress ? `Uploading ${progress.done} of ${progress.total}…` : 'Choose photos'}
        </button>
        {report.length > 0 && (
          <ul className="mt-4 space-y-1 text-xs text-ink-muted">
            {report.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        )}
      </div>

      {photos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline p-10 text-center text-sm text-ink-muted">No photos yet. Add the first ones above.</p>
      ) : (
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {photos.map((p, i) => {
            const e = edits[p.id] ?? { caption: p.caption ?? '', captionAr: p.captionAr ?? '' };
            const dirty = e.caption !== (p.caption ?? '') || e.captionAr !== (p.captionAr ?? '');
            return (
              <li key={p.id} className={`overflow-hidden rounded-xl border border-hairline bg-canvas-card ${p.published ? '' : 'opacity-60'}`}>
                <div className="relative aspect-[4/3] bg-navy/5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt="" width={p.width} height={p.height} className="h-full w-full object-cover" loading="lazy" />
                  <span className="absolute bottom-2 start-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    #{i + 1} · {kb(p.bytes)}
                  </span>
                </div>
                <div className="space-y-2 p-3">
                  <input
                    value={e.caption}
                    onChange={(ev) => setEdits({ ...edits, [p.id]: { ...e, caption: ev.target.value } })}
                    placeholder="Short description (optional)"
                    className={input}
                    maxLength={140}
                    aria-label="Description (English)"
                  />
                  <input
                    value={e.captionAr}
                    onChange={(ev) => setEdits({ ...edits, [p.id]: { ...e, captionAr: ev.target.value } })}
                    placeholder="وصف قصير (اختياري)"
                    className={input}
                    dir="rtl"
                    maxLength={140}
                    aria-label="Description (Arabic)"
                  />
                  <div className="flex items-center justify-between">
                    <div className="flex items-center">
                      <button onClick={() => update(p.id, { move: -1 })} disabled={i === 0} className="p-1.5 text-ink-muted hover:text-navy disabled:opacity-30" title="Move earlier">
                        <ArrowLeft size={15} />
                      </button>
                      <button onClick={() => update(p.id, { move: 1 })} disabled={i === photos.length - 1} className="p-1.5 text-ink-muted hover:text-navy disabled:opacity-30" title="Move later">
                        <ArrowRight size={15} />
                      </button>
                      <button
                        onClick={() => update(p.id, { published: !p.published })}
                        className="p-1.5 text-ink-muted hover:text-navy"
                        title={p.published ? 'On the site: click to hide' : 'Hidden: click to show on the site'}
                        aria-pressed={p.published}
                      >
                        {p.published ? <Eye size={15} /> : <EyeOff size={15} />}
                      </button>
                      <button onClick={() => remove(p)} className="p-1.5 text-ink-muted hover:text-red-500" title="Delete">
                        <Trash2 size={15} />
                      </button>
                    </div>
                    {dirty && (
                      <button onClick={() => saveCaptions(p)} className="inline-flex items-center gap-1 rounded-md bg-navy px-2.5 py-1 text-xs font-bold text-white">
                        <Save size={12} /> Save
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
