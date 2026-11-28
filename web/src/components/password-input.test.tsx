import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { PasswordInput } from './password-input';

function Harness({ onSubmit }: { onSubmit: (v: { password: string }) => void }) {
  const form = useForm<{ password: string }>({ defaultValues: { password: '' } });
  return (
    <form onSubmit={form.handleSubmit(onSubmit)}>
      <label htmlFor="password">Password</label>
      <PasswordInput id="password" autoComplete="current-password" {...form.register('password')} />
      <button type="submit">Submit</button>
    </form>
  );
}

describe('PasswordInput', () => {
  it('hides the password by default and toggles plain text with the eye button', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness onSubmit={vi.fn()} />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');

    const toggle = screen.getByRole('button', { name: 'Show password' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('does not submit the form when the eye button is clicked, and keeps the value', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderWithIntl(<Harness onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Password')).toHaveValue('correct-horse-battery');

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).toHaveBeenCalledWith({ password: 'correct-horse-battery' }, expect.anything());
  });

  it('turns off autocorrect and spellcheck so plain text is not sent to a dictionary', () => {
    renderWithIntl(<Harness onSubmit={vi.fn()} />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('spellcheck', 'false');
    expect(input).toHaveAttribute('autocorrect', 'off');
    expect(input).toHaveAttribute('autocapitalize', 'none');
  });

  it('is translated in Vietnamese', () => {
    renderWithIntl(<Harness onSubmit={vi.fn()} />, 'vi');
    expect(screen.getByRole('button', { name: 'Hiện mật khẩu' })).toBeInTheDocument();
  });
});
