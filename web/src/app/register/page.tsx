import { LoadingSkeleton } from '@/components/loading';
import { Suspense } from 'react';
import { AuthForm } from '@/components/auth-form';

export default function RegisterPage() {
  return (
    <Suspense fallback={<LoadingSkeleton variant="form" />}>
      <AuthForm mode="register" />
    </Suspense>
  );
}
