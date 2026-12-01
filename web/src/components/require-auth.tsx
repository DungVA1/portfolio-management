'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/lib/auth/auth-context';
import { LoadingSkeleton } from './loading';

/** Client-side guard for logged-in pages. The API enforces auth on every request regardless. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, pathname, router]);

  if (status !== 'authenticated')
    return (
      <LoadingSkeleton
        variant={
          pathname === '/account'
            ? 'account'
            : pathname === '/plans'
              ? 'plans'
              : pathname === '/portfolio'
                ? 'overview'
                : 'portfolio'
        }
      />
    );
  return <>{children}</>;
}
