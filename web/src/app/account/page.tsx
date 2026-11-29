'use client';

import { AccountSettings } from '@/components/account-settings';
import { RequireAuth } from '@/components/require-auth';
import { useAuth } from '@/lib/auth/auth-context';
import { useMe } from '@/lib/api/hooks';

function Account() {
  const { user } = useAuth();
  const me = useMe();
  return user ? <AccountSettings user={me.data ?? user} /> : null;
}

export default function AccountPage() {
  return (
    <RequireAuth>
      <Account />
    </RequireAuth>
  );
}
