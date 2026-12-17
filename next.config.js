const createNextIntlPlugin = require('next-intl/plugin');

// Points next-intl at the per-request config (locale + message catalogue).
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['*.replit.dev', '*.repl.co', '*.spock.replit.dev'],
  // Type errors fail the build (the type-check is clean, and CI runs it on
  // every pull request). The project has no ESLint setup, so linting stays
  // off rather than printing a "not installed" warning on every build.
  eslint: { ignoreDuringBuilds: true },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com' },
      { protocol: 'https', hostname: 'img.youtube.com' },
      { protocol: 'https', hostname: 'i.vimeocdn.com' },
      { protocol: 'https', hostname: '*.replit.dev' },
      { protocol: 'https', hostname: '*.repl.co' },
    ]
  },
  experimental: {
    serverActions: {
      allowedOrigins: [
        'localhost:5000',
        '*.replit.dev',
        '*.repl.co',
      ]
    }
  },
  // OAuth discovery for the Claude connector (src/lib/oauth.ts). Clients try
  // both the bare path and the path-suffixed form (RFC 9728 / RFC 8414).
  async rewrites() {
    return [
      { source: '/.well-known/oauth-protected-resource', destination: '/api/oauth/metadata/resource' },
      { source: '/.well-known/oauth-protected-resource/:path*', destination: '/api/oauth/metadata/resource' },
      { source: '/.well-known/oauth-authorization-server', destination: '/api/oauth/metadata/server' },
      { source: '/.well-known/oauth-authorization-server/:path*', destination: '/api/oauth/metadata/server' },
      { source: '/.well-known/openid-configuration', destination: '/api/oauth/metadata/server' },
    ];
  },
  // Demos are static files in public/demos/. Link to index.html so relative
  // asset paths resolve; the bare path redirects there. The retired Luban POS
  // demo's old links land on the dashboard demo that replaced it.
  async redirects() {
    return [
      { source: '/demos/dashboard', destination: '/demos/dashboard/index.html', permanent: false },
      { source: '/demos/dashboard/', destination: '/demos/dashboard/index.html', permanent: false },
      { source: '/demos/pos', destination: '/demos/dashboard/index.html', permanent: false },
      { source: '/demos/pos/:path*', destination: '/demos/dashboard/index.html', permanent: false },
    ];
  },
  async headers() {
    // Public media is served with max-age=0 by default, so every visit
    // re-checked the hero video. A week of caching, then a background
    // refresh; a day for share images and posters, which change more often.
    const mediaCache = 'public, max-age=604800, stale-while-revalidate=86400';
    const imageCache = 'public, max-age=86400, stale-while-revalidate=604800';
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
        ],
      },
      // Files with an extension skip the middleware, so the demo gets the
      // site's security headers here (no frames or embeds needed).
      {
        source: '/demos/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Robots-Tag', value: 'noindex' },
          {
            key: 'Content-Security-Policy',
            value: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
      { source: '/og/:file*', headers: [{ key: 'Cache-Control', value: imageCache }] },
      { source: '/hero/:file*', headers: [{ key: 'Cache-Control', value: imageCache }] },
      { source: '/brand/:file*', headers: [{ key: 'Cache-Control', value: imageCache }] },
      // Last, so videos under /hero/ get the media policy, not the image one.
      { source: '/:file(.*\\.mp4)', headers: [{ key: 'Cache-Control', value: mediaCache }] },
    ];
  },
};

module.exports = withNextIntl(nextConfig);
