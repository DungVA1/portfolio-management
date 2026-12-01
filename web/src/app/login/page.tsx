import { LoadingSkeleton } from '@/components/loading';
import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingSkeleton variant="form" />}>
      <AuthForm mode="login" />
    </Suspense>
  );
}
