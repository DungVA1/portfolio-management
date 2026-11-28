'use client';

import { AccountSettings } from '@/components/account-settings';
import { RequireAuth } from '@/components/require-auth';
import { useAuth } from '@/lib/auth/auth-context';

function Account() {
  const { user } = useAuth();
  return user ? <AccountSettings user={user} /> : null;
}

export default function AccountPage() {
  return (
    <RequireAuth>
      <Account />
    </RequireAuth>
  );
}
