import { NextRequest, NextResponse } from 'next/server';
import { getServerEnv } from '@/env';

export const runtime = 'nodejs';
const OPERATIONS: Record<string, ReadonlySet<string>> = {
  POST: new Set(['login', 'register', 'refresh', 'logout', 'change-password']),
  GET: new Set(['me']),
  PATCH: new Set(['me']),
};

/** Keep the API's scoped HttpOnly refresh cookie on the web origin, including separate-site deployments. */
async function proxyAuth(request: NextRequest, context: { params: Promise<{ operation: string }> }) {
  const { operation } = await context.params;
  if (!OPERATIONS[request.method]?.has(operation))
    return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  const headers = new Headers({ Accept: 'application/json' });
  for (const name of ['content-type', 'authorization', 'origin', 'x-forwarded-for', 'x-real-ip']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Do not forward unrelated web cookies to the API.
  const refresh = request.method === 'POST' ? request.cookies.get('refresh_token') : undefined;
  if (refresh) headers.set('cookie', `refresh_token=${encodeURIComponent(refresh.value)}`);

  try {
    const body = await request.text();
    const upstream = await fetch(`${getServerEnv().INTERNAL_API_URL}/api/v1/auth/${operation}`, {
      method: request.method,
      headers,
      body: body || undefined,
      cache: 'no-store',
      redirect: 'manual',
    });
    const responseHeaders = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of ['content-type', 'retry-after', 'www-authenticate']) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    // Preserve HttpOnly, Secure, SameSite, Path and expiry; the API sets no Domain attribute.
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append('set-cookie', cookie);
    return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return NextResponse.json(
      { code: 'NETWORK_ERROR', message: 'Authentication service is unavailable' },
      {
        status: 502,
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  }
}

export { proxyAuth as POST, proxyAuth as GET, proxyAuth as PATCH };
