import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
// Importing the env module validates NEXT_PUBLIC_* at build time: a bad value fails `next build`.
// Server-only variables are validated at server start (src/instrumentation.ts), not at build time.
import { clientEnv, getApiProxyTarget } from './src/env';

void clientEnv;


const nextConfig: NextConfig = {
  // required by the Dockerfile (copies .next/standalone)
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
  /**
   * Optional (Vercel): serve the API under this site's own origin. Browsers then call
   * https://<web>/api/v1/... and the refresh cookie stays first-party; separate *.vercel.app
   * projects are different sites, so a cross-site cookie would never be sent.
   */
  async rewrites() {
    const target = getApiProxyTarget();
    return target ? [{ source: '/api/v1/:path*', destination: `${target}/api/v1/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);
