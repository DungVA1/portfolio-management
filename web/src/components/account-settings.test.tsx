import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import type { User } from '@/lib/api/types';
import { renderWithIntl } from '@/test/render';
import { AccountSettings } from './account-settings';

const push = vi.fn();
const auth = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  logout: vi.fn(),
  user: null as User | null,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/lib/auth/auth-context', () => ({ useAuth: () => auth }));
vi.mock('@/lib/api/hooks', () => ({
  usePlans: () => ({
    data: [{ code: 'FREE', name: 'Free', maxPortfolios: 3, maxTransactionsPerPortfolio: 15 }],
    isPending: false,
    isError: false,
  }),
}));

const me: User = { email: 'dung@example.com', name: null, plan: { code: 'FREE', name: 'Free' }, createdAt: '2026-01-15T00:00:00.000Z' };

function setup() {
  auth.user = me;
  const user = userEvent.setup();
  renderWithIntl(<AccountSettings user={me} />);
  return user;
}

describe('AccountSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.updateProfile.mockImplementation(async (name: string | null) => ({ ...me, name }));
    auth.changePassword.mockResolvedValue(me);
    auth.logout.mockResolvedValue(undefined);
  });

  it('shows the email read-only', () => {
    setup();
    const email = screen.getByLabelText('Email');
    expect(email).toHaveValue('dung@example.com');
    expect(email).toHaveAttribute('readonly');
    expect(screen.getByText('Your email is your login and cannot be changed.')).toBeInTheDocument();
  });

  it('updates the display name (trimmed; empty means no name)', async () => {
    const user = setup();
    const save = screen.getByRole('button', { name: 'Save profile' });
    expect(save).toBeDisabled();
    await user.type(screen.getByLabelText('Display name'), '  Dung  ');
    await user.click(save);
    expect(auth.updateProfile).toHaveBeenCalledWith('Dung');
    expect(await screen.findByText('Profile saved.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Display name'));
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(auth.updateProfile).toHaveBeenLastCalledWith(null));
  });

  it('validates the new password before calling the API', async () => {
    const user = setup();
    await user.type(screen.getByLabelText('Current password'), 'current-password');
    await user.type(screen.getByLabelText('New password'), 'short');
    await user.type(screen.getByLabelText('Confirm new password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('Password must be 10 to 128 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it('changes the password and clears the form', async () => {
    const user = setup();
    await user.type(screen.getByLabelText('Current password'), 'current-password');
    await user.type(screen.getByLabelText('New password'), 'brand-new-password');
    await user.type(screen.getByLabelText('Confirm new password'), 'brand-new-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(auth.changePassword).toHaveBeenCalledWith('current-password', 'brand-new-password');
    expect(await screen.findByText('Password changed. Other devices have been signed out.')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toHaveValue('');
  });

  it('shows a wrong current password', async () => {
    auth.changePassword.mockRejectedValue(new ApiError(400, { code: 'INVALID_CURRENT_PASSWORD', message: 'no' }));
    const user = setup();
    await user.type(screen.getByLabelText('Current password'), 'wrong-password');
    await user.type(screen.getByLabelText('New password'), 'brand-new-password');
    await user.type(screen.getByLabelText('Confirm new password'), 'brand-new-password');
    await user.click(screen.getByRole('button', { name: 'Change password' }));
    expect(await screen.findByText('The current password is incorrect.')).toBeInTheDocument();
  });

  it('logs out from this page and goes home', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    expect(auth.logout).toHaveBeenCalled();
    await waitFor(() => expect(push).toHaveBeenCalledWith('/'));
  });
});
