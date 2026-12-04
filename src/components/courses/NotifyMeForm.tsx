'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { BellRing, CheckCircle } from 'lucide-react';
import { Honeypot, HONEYPOT_FIELD, honeypotValue } from '@/components/Honeypot';

/** Replaces checkout on a coming-soon course: name + email, saved as a waitlist lead. */
export function NotifyMeForm({ slug, defaultName = '', defaultEmail = '' }: { slug: string; defaultName?: string; defaultEmail?: string }) {
  const t = useTranslations('comingSoon');
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trap = honeypotValue(e.currentTarget);
    setStatus('sending');
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(slug)}/notify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, [HONEYPOT_FIELD]: trap }),
      });
      setStatus(res.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    }
  };

  if (status === 'sent') {
    return (
      <div role="status" className="flex items-start gap-3 rounded-lg border border-teal/30 bg-teal/[0.06] p-4">
        <CheckCircle size={20} aria-hidden className="mt-0.5 flex-shrink-0 text-teal-ink" />
        <div>
          <p className="text-sm font-semibold text-navy">{t('sentTitle')}</p>
          <p className="mt-1 text-sm text-ink-muted">{t('sentBody')}</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm text-ink-muted">{t('formLede')}</p>
      <div>
        <label className="fl-label" htmlFor="cs-name">{t('name')}</label>
        <input id="cs-name" required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="fl-input" />
      </div>
      <div>
        <label className="fl-label" htmlFor="cs-email">{t('email')}</label>
        <input id="cs-email" type="email" required maxLength={200} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="fl-input" />
      </div>
      <Honeypot />
      <button
        type="submit"
        disabled={status === 'sending'}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        data-cursor="hover"
      >
        <BellRing size={16} aria-hidden />
        {status === 'sending' ? t('sending') : t('submit')}
      </button>
      {status === 'error' && (
        <p role="alert" className="text-sm text-red-600">
          {t('error')}
        </p>
      )}
    </form>
  );
}
