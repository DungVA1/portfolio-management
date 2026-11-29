import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { Header } from './header';

const nav = vi.hoisted(() => ({ pathname: '/', refresh: vi.fn() }));
const auth = vi.hoisted(() => ({
  value: { status: 'anonymous', user: null } as { status: string; user: unknown },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ refresh: nav.refresh, push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/auth/auth-context', () => ({ useAuth: () => auth.value }));

const signedIn = (name: string | null) => {
  auth.value = {
    status: 'authenticated',
    user: { id: 'u1', email: 'dung@example.com', name, createdAt: '2026-01-01T00:00:00.000Z' },
  };
};

describe('Header', () => {
  beforeEach(() => {
    nav.pathname = '/';
    nav.refresh.mockReset();
    auth.value = { status: 'anonymous', user: null };
    document.cookie = 'NEXT_LOCALE=; max-age=0; path=/';
  });

  it('shows the Portfolio Management logo and a menu with the current page marked', () => {
    signedIn(null);
    nav.pathname = '/portfolio/abc';
    renderWithIntl(<Header />);
    expect(screen.getByRole('link', { name: 'Portfolio Management' })).toHaveAttribute('href', '/');
    const menu = within(screen.getByRole('navigation', { name: 'Main menu' }));
    expect(menu.getByRole('link', { name: 'Prices' })).not.toHaveAttribute('aria-current');
    expect(menu.getByRole('link', { name: 'Portfolio' })).toHaveAttribute('aria-current', 'page');
  });

  it('has no log out button; the user name links to the account page', () => {
    signedIn('Dung');
    renderWithIntl(<Header />);
    expect(screen.queryByRole('button', { name: /log out/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Account settings for Dung' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('falls back to the email when there is no name', () => {
    signedIn(null);
    renderWithIntl(<Header />);
    expect(screen.getByRole('link', { name: 'Account settings for dung@example.com' })).toHaveAttribute(
      'href',
      '/account',
    );
  });

  it('anonymous users see Prices only, plus log in and sign up', () => {
    renderWithIntl(<Header />);
    expect(
      within(screen.getByRole('navigation'))
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(['Prices']);
    expect(screen.getByRole('link', { name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign up' })).toBeInTheDocument();
  });

  it('switches language with the segmented control', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Header />);
    const group = within(screen.getByRole('radiogroup', { name: 'Language' }));
    expect(group.getByRole('radio', { name: 'English' })).toBeChecked();
    const vie = group.getByRole('radio', { name: 'Tiếng Việt' });
    expect(vie.closest('label')).toHaveTextContent('VI');
    expect(vie).not.toBeChecked();

    await user.click(group.getByRole('radio', { name: 'English' }).closest('label')!);
    expect(nav.refresh).not.toHaveBeenCalled();
    await user.click(vie.closest('label')!);
    expect(document.cookie).toContain('NEXT_LOCALE=vi');
    expect(nav.refresh).toHaveBeenCalledTimes(1);
  });

  it('is translated in Vietnamese', () => {
    signedIn(null);
    renderWithIntl(<Header />, 'vi');
    expect(screen.getByRole('link', { name: 'Giá vàng' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Tiếng Việt' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'English' }).closest('label')).toHaveTextContent('EN');
  });
});
