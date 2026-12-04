'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { BellRing, CheckCircle, Loader2 } from 'lucide-react';

/** The query flag that brings a visitor back from Google ready to join the list. */
const RETURN_FLAG = 'notify';

/**
 * Replaces checkout on a coming-soon course: one "Notify me" button. A visitor
 * who isn't signed in goes through Google first and comes back with
 * ?notify=1, which joins the list without a second click. The name and email
 * come from the account, so every sign-up is a real, verified address.
 */
export function NotifyMeForm({ slug, signedIn, onList }: { slug: string; signedIn: boolean; onList: boolean }) {
  const t = useTranslations('comingSoon');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>(onList ? 'sent' : 'idle');
  const autoRan = useRef(false);

  const join = useCallback(async () => {
    setStatus('sending');
    try {
      const res = await fetch(`/api/courses/${encodeURIComponent(slug)}/notify`, { method: 'POST' });
      setStatus(res.ok ? 'sent' : 'error');
    } catch {
      setStatus('error');
    }
  }, [slug]);

  // Back from Google: finish the sign-up, then drop the flag from the address.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(RETURN_FLAG) || autoRan.current) return;
    autoRan.current = true;
    url.searchParams.delete(RETURN_FLAG);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    if (signedIn && !onList) join();
  }, [signedIn, onList, join]);

  const onClick = () => {
    if (signedIn) {
      join();
      return;
    }
    setStatus('sending');
    const back = new URL(window.location.href);
    back.searchParams.set(RETURN_FLAG, '1');
    signIn('google', { callbackUrl: back.pathname + back.search });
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
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">{signedIn ? t('ledeSignedIn') : t('formLede')}</p>
      <button
        type="button"
        onClick={onClick}
        disabled={status === 'sending'}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
        data-cursor="hover"
      >
        {status === 'sending' ? <Loader2 size={16} aria-hidden className="animate-spin" /> : <BellRing size={16} aria-hidden />}
        {status === 'sending' ? t('sending') : t('submit')}
      </button>
      {!signedIn && <p className="text-center text-xs text-ink-muted">{t('googleNote')}</p>}
      {status === 'error' && (
        <p role="alert" className="text-sm text-red-600">
          {t('error')}
        </p>
      )}
    </div>
  );
}
