'use client';

import { Button, TextInput, Form } from './ui';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '@/lib/auth/auth-context';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { useErrorMessage } from '@/lib/use-error-message';
import { LoadingSkeleton } from './loading';
import { PasswordInput } from './password-input';
import { ErrorState } from './states';

// Messages are translation keys under `validation.*`
const email = z.string().trim().min(1, 'required').email('email');
const password = z.string().min(10, 'passwordLength').max(128, 'passwordLength');

const loginSchema = z.object({ email, password: z.string().min(1, 'required') });
const registerSchema = z
  .object({ email, password, confirmPassword: z.string().min(1, 'required') })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'passwordMismatch',
  });

type FormValues = { email: string; password: string; confirmPassword?: string };

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const auth = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeRedirectPath(searchParams.get('next'));
  const [serverError, setServerError] = useState<unknown>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(mode === 'login' ? loginSchema : registerSchema) as never,
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (auth.status === 'authenticated') router.replace(next);
  }, [auth.status, next, router]);

  if (auth.status === 'loading') return <LoadingSkeleton variant="form" label={t('auth.checking')} />;

  const onSubmit = form.handleSubmit(async (values) => {
    setServerError(null);
    try {
      if (mode === 'login') await auth.login(values.email.trim(), values.password);
      else await auth.register(values.email.trim(), values.password);
      router.replace(next);
    } catch (error) {
      setServerError(error);
    }
  });

  const fieldError = (key?: string) =>
    key ? <p className="field-error">{t(`validation.${key}` as 'validation.required')}</p> : null;

  return (
    <div className="auth-shell mx-auto max-w-sm">
      <Form onSubmit={onSubmit} noValidate className="card auth-panel space-y-5">
        <h1 className="text-xl font-semibold">
          {mode === 'login' ? t('auth.loginTitle') : t('auth.registerTitle')}
        </h1>

        {serverError != null && <ErrorState message={errorMessage(serverError)} />}

        <div>
          <label htmlFor="email" className="label">
            {t('auth.email')}
          </label>
          <TextInput
            id="email"
            type="email"
            autoComplete="email"
            className="input"
            {...form.register('email')}
          />
          {fieldError(errors.email?.message)}
        </div>

        <div>
          <label htmlFor="password" className="label">
            {t('auth.password')}
          </label>
          <PasswordInput
            id="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            {...form.register('password')}
          />
          {mode === 'register' && !errors.password && (
            <p className="mt-1 text-xs text-stone-500">{t('auth.passwordHint')}</p>
          )}
          {fieldError(errors.password?.message)}
        </div>

        {mode === 'register' && (
          <div>
            <label htmlFor="confirmPassword" className="label">
              {t('auth.confirmPassword')}
            </label>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              {...form.register('confirmPassword')}
            />
            {fieldError(errors.confirmPassword?.message)}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          disabled={isSubmitting}
          loading={isSubmitting}
        >
          {mode === 'login' ? t('auth.submitLogin') : t('auth.submitRegister')}
        </Button>

        <p className="text-center text-sm text-stone-600">
          {mode === 'login' ? t('auth.noAccount') : t('auth.haveAccount')}{' '}
          <Link href={mode === 'login' ? '/register' : '/login'} className="text-amber-700 underline">
            {mode === 'login' ? t('nav.register') : t('nav.login')}
          </Link>
        </p>
      </Form>
    </div>
  );
}
