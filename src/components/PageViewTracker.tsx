'use client';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Counts page views for the daily visitor report (POST /api/track). No
 * cookies or storage; the outside referrer is sent with the first view only,
 * since later views are clicks within the site.
 */
export function PageViewTracker() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (!pathname || navigator.webdriver) return;
    const body = JSON.stringify({ p: pathname, r: first.current ? document.referrer : '' });
    first.current = false;
    try {
      if (!navigator.sendBeacon?.('/api/track', body)) {
        fetch('/api/track', { method: 'POST', body, keepalive: true }).catch(() => {});
      }
    } catch {
      /* never break the page over a count */
    }
  }, [pathname]);

  return null;
}
