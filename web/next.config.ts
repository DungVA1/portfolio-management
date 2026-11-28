import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
// Importing the env module validates NEXT_PUBLIC_* at build time: a bad value fails `next build`.
// Server-only variables are validated at server start (src/instrumentation.ts), not at build time.
import { clientEnv } from './src/env';

void clientEnv;

const nextConfig: NextConfig = {
  // required by the Dockerfile (copies .next/standalone)
  output: 'standalone',
  poweredByHeader: false,
  reactStrictMode: true,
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
