'use client';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Save, Trash2 } from 'lucide-react';
import { fetchList } from '@/lib/fetch-list';
import { parseYouTubeId, thumbnailUrl, watchUrl } from '@/lib/youtube';

type Video = { id: string; youtubeId: string; title: string; titleAr: string | null; published: boolean; sortOrder: number };

const input =
  'w-full bg-canvas-card border border-hairline rounded-lg px-3 py-2 text-sm text-navy placeholder:text-ink-muted focus:outline-none focus:border-teal-500/50';

/** Admin > Workshop Videos: the YouTube videos that float on the home and courses pages. */
export default function AdminWorkshopVideosPage() {
  const [videos, setVideos] = useState<Video[]>([]);
  const [form, setForm] = useState({ url: '', title: '', titleAr: '' });
  const [edits, setEdits] = useState<Record<string, { title: string; titleAr: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => setVideos(await fetchList('/api/admin/workshop-videos'));
  useEffect(() => {
    load();
  }, []);

  const previewId = parseYouTubeId(form.url);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    const res = await fetch('/api/admin/workshop-videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = await res?.json().catch(() => ({}));
      setError(data?.error || 'Could not save the video.');
      return;
    }
    setForm({ url: '', title: '', titleAr: '' });
    load();
  };

  const update = async (id: string, body: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/workshop-videos/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null);
    if (!res?.ok) alert('Could not update the video. Please try again.');
    load();
  };

  const remove = async (v: Video) => {
    if (!confirm(`Remove "${v.title}" from the website? The video stays on YouTube.`)) return;
    await fetch(`/api/admin/workshop-videos/${v.id}`, { method: 'DELETE' });
    load();
  };

  const saveTitles = async (v: Video) => {
    const e = edits[v.id];
    if (!e?.title.trim()) return;
    await update(v.id, { title: e.title, titleAr: e.titleAr });
    setEdits(({ [v.id]: _, ...rest }) => rest);
  };

  const live = videos.filter((v) => v.published).length;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h1 className="text-2xl font-black tracking-tight text-navy">Workshop Videos</h1>
      </div>
      <p className="mb-8 max-w-2xl text-sm text-ink-muted">
        YouTube videos from our workshops. Published ones float in 3D on the home page and the courses page, in this order. The section stays
        hidden until at least one is published. {videos.length > 0 && <strong className="text-navy">{live} of {videos.length} on the site.</strong>}
      </p>

      <form onSubmit={add} className="mb-10 rounded-xl border border-hairline bg-canvas-card p-6">
        <h2 className="mb-4 font-bold text-navy">Add a video</h2>
        <div className="grid gap-4 md:grid-cols-[1fr_200px]">
          <div className="space-y-3">
            <input
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="YouTube link, e.g. https://youtu.be/…"
              className={input}
              dir="ltr"
              required
            />
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title (English)" className={input} maxLength={120} required />
            <input
              value={form.titleAr}
              onChange={(e) => setForm({ ...form, titleAr: e.target.value })}
              placeholder="العنوان بالعربية (اختياري)"
              className={input}
              dir="rtl"
              maxLength={120}
            />
          </div>
          <div className="relative aspect-video overflow-hidden rounded-lg border border-hairline bg-navy/5">
            {previewId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={thumbnailUrl(previewId)} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center p-3 text-center text-xs text-ink-muted">
                {form.url ? "That isn't a YouTube video link" : 'Preview'}
              </span>
            )}
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={busy || !previewId}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Plus size={16} /> {busy ? 'Saving…' : 'Add video'}
        </button>
      </form>

      {videos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-hairline p-10 text-center text-sm text-ink-muted">No videos yet. Add the first one above.</p>
      ) : (
        <ol className="space-y-3">
          {videos.map((v, i) => {
            const e = edits[v.id] ?? { title: v.title, titleAr: v.titleAr ?? '' };
            const dirty = e.title !== v.title || e.titleAr !== (v.titleAr ?? '');
            return (
              <li
                key={v.id}
                className={`grid items-center gap-4 rounded-xl border border-hairline bg-canvas-card p-3 sm:grid-cols-[160px_1fr_auto] ${v.published ? '' : 'opacity-60'}`}
              >
                <a href={watchUrl(v.youtubeId)} target="_blank" rel="noopener noreferrer" className="relative block aspect-video overflow-hidden rounded-lg">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbnailUrl(v.youtubeId)} alt="" className="h-full w-full object-cover" />
                </a>
                <div className="space-y-2">
                  <input value={e.title} onChange={(ev) => setEdits({ ...edits, [v.id]: { ...e, title: ev.target.value } })} className={input} maxLength={120} aria-label="Title (English)" />
                  <input
                    value={e.titleAr}
                    onChange={(ev) => setEdits({ ...edits, [v.id]: { ...e, titleAr: ev.target.value } })}
                    placeholder="العنوان بالعربية (اختياري)"
                    className={input}
                    dir="rtl"
                    maxLength={120}
                    aria-label="Title (Arabic)"
                  />
                </div>
                <div className="flex items-center gap-1 sm:flex-col sm:items-end">
                  {dirty && (
                    <button onClick={() => saveTitles(v)} className="inline-flex items-center gap-1 rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white" title="Save titles">
                      <Save size={13} /> Save
                    </button>
                  )}
                  <div className="flex items-center">
                    <button onClick={() => update(v.id, { move: -1 })} disabled={i === 0} className="p-2 text-ink-muted hover:text-navy disabled:opacity-30" title="Move up">
                      <ArrowUp size={16} />
                    </button>
                    <button onClick={() => update(v.id, { move: 1 })} disabled={i === videos.length - 1} className="p-2 text-ink-muted hover:text-navy disabled:opacity-30" title="Move down">
                      <ArrowDown size={16} />
                    </button>
                    <button
                      onClick={() => update(v.id, { published: !v.published })}
                      className="p-2 text-ink-muted hover:text-navy"
                      title={v.published ? 'On the site: click to hide' : 'Hidden: click to show on the site'}
                      aria-pressed={v.published}
                    >
                      {v.published ? <Eye size={16} /> : <EyeOff size={16} />}
                    </button>
                    <button onClick={() => remove(v)} className="p-2 text-ink-muted hover:text-red-500" title="Remove">
                      <Trash2 size={16} />
                    </button>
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
