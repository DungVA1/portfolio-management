'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { User } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { formatDate } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { PasswordInput } from './password-input';
import { ErrorState } from './states';
import { AccountPlan } from './account-plan';

// Messages are translation keys under `validation.*`
const profileSchema = z.object({ name: z.string().trim().max(60, 'nameLength') });
const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'required'),
    newPassword: z.string().min(10, 'passwordLength').max(128, 'passwordLength'),
    confirmPassword: z.string().min(1, 'required'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'passwordMismatch' })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ['newPassword'], message: 'samePassword' });

type ProfileValues = z.input<typeof profileSchema>;
type PasswordValues = z.input<typeof passwordSchema>;

function useFieldError() {
  const t = useTranslations('validation');
  return (key?: string) => (key ? <p className="field-error">{t(key as 'required')}</p> : null);
}

function SuccessNote({ children }: { children: string }) {
  return (
    <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
      {children}
    </p>
  );
}

export function AccountSettings({ user }: { user: User }) {
  const t = useTranslations('account');
  const locale = useLocale();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">{t('title')}</h1>
        <p className="mt-1 text-sm text-stone-500">{t('memberSince', { date: formatDate(user.createdAt, locale) })}</p>
      </div>
      <ProfileForm user={user} />
      <AccountPlan plan={user.plan} />
      <ChangePasswordForm />
      <LogoutSection />
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const t = useTranslations('account');
  const auth = useAuth();
  const errorMessage = useErrorMessage();
  const fieldError = useFieldError();
  const [serverError, setServerError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name ?? '' } });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async ({ name }) => {
    setServerError(null);
    setSaved(false);
    try {
      const updated = await auth.updateProfile(name.trim() || null);
      form.reset({ name: updated.name ?? '' });
      setSaved(true);
    } catch (error) {
      setServerError(error);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="card space-y-4" aria-labelledby="profile-title">
      <h2 id="profile-title" className="text-lg font-semibold">
        {t('profileTitle')}
      </h2>
      {serverError != null && <ErrorState message={errorMessage(serverError)} />}
      {saved && <SuccessNote>{t('profileSaved')}</SuccessNote>}

      <div>
        <label htmlFor="account-email" className="label">
          {t('email')}
        </label>
        <input
          id="account-email"
          type="email"
          value={user.email}
          readOnly
          aria-describedby="account-email-hint"
          className="input cursor-not-allowed bg-stone-50 text-stone-600"
        />
        <p id="account-email-hint" className="mt-1 text-xs text-stone-500">
          {t('emailLocked')}
        </p>
      </div>

      <div>
        <label htmlFor="account-name" className="label">
          {t('name')}
        </label>
        <input id="account-name" type="text" autoComplete="name" maxLength={60} aria-describedby="account-name-hint" className="input" {...form.register('name')} />
        {errors.name ? (
          fieldError(errors.name.message)
        ) : (
          <p id="account-name-hint" className="mt-1 text-xs text-stone-500">
            {t('nameHint')}
          </p>
        )}
      </div>

      <button type="submit" className="btn-primary" disabled={isSubmitting || !isDirty}>
        {t('saveProfile')}
      </button>
    </form>
  );
}

function ChangePasswordForm() {
  const t = useTranslations();
  const auth = useAuth();
  const errorMessage = useErrorMessage();
  const fieldError = useFieldError();
  const [serverError, setServerError] = useState<unknown>(null);
  const [changed, setChanged] = useState(false);
  const form = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setServerError(null);
    setChanged(false);
    try {
      await auth.changePassword(currentPassword, newPassword);
      form.reset();
      setChanged(true);
    } catch (error) {
      setServerError(error);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="card space-y-4" aria-labelledby="password-title">
      <h2 id="password-title" className="text-lg font-semibold">
        {t('account.passwordTitle')}
      </h2>
      {serverError != null && <ErrorState message={errorMessage(serverError)} />}
      {changed && <SuccessNote>{t('account.passwordChanged')}</SuccessNote>}

      {/* lets password managers attach the new password to the right account */}
      <input type="text" name="username" autoComplete="username" value={auth.user?.email ?? ''} readOnly hidden />

      <div>
        <label htmlFor="current-password" className="label">
          {t('account.currentPassword')}
        </label>
        <PasswordInput id="current-password" autoComplete="current-password" {...form.register('currentPassword')} />
        {fieldError(errors.currentPassword?.message)}
      </div>
      <div>
        <label htmlFor="new-password" className="label">
          {t('account.newPassword')}
        </label>
        <PasswordInput id="new-password" autoComplete="new-password" {...form.register('newPassword')} />
        {errors.newPassword ? fieldError(errors.newPassword.message) : <p className="mt-1 text-xs text-stone-500">{t('auth.passwordHint')}</p>}
      </div>
      <div>
        <label htmlFor="confirm-new-password" className="label">
          {t('account.confirmNewPassword')}
        </label>
        <PasswordInput id="confirm-new-password" autoComplete="new-password" {...form.register('confirmPassword')} />
        {fieldError(errors.confirmPassword?.message)}
      </div>

      <button type="submit" className="btn-primary" disabled={isSubmitting}>
        {t('account.submitPassword')}
      </button>
    </form>
  );
}

function LogoutSection() {
  const t = useTranslations('account');
  const { logout } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <section className="card flex flex-wrap items-center justify-between gap-3" aria-labelledby="session-title">
      <div>
        <h2 id="session-title" className="text-lg font-semibold">
          {t('sessionTitle')}
        </h2>
        <p className="text-sm text-stone-500">{t('sessionHint')}</p>
      </div>
      <button
        type="button"
        disabled={pending}
        className="btn-secondary border-red-200! text-red-700! hover:bg-red-50!"
        onClick={async () => {
          setPending(true);
          await logout();
          router.push('/');
        }}
      >
        {t('logout')}
      </button>
    </section>
  );
}
