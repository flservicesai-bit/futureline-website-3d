// Counts a demo opening for the site's daily visitor report (POST /api/track).
// No cookies or storage. Shared by every demo in /demos.
try {
  navigator.sendBeacon('/api/track', JSON.stringify({ p: location.pathname, r: document.referrer }));
} catch (e) {
  /* a count must never break the demo */
}
