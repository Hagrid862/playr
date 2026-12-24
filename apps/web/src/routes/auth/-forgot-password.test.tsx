import { customRender } from '@repo/testing/web';
import { fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouteComponent } from './forgot-password';

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => () => ({}),
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a href="/auth/login">{children}</a>,
}));

vi.mock('@/hooks/api/auth', () => ({
  useForgotPassword: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
  useRecoverPassword: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe('forgot password', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('returns to the code step after a reload, until another email is chosen', () => {
    sessionStorage.setItem('reset-password-pending-email', 'listener@example.com');

    customRender(<RouteComponent />);

    expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
    expect(screen.getByText('listener@example.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /use a different email/i }));

    expect(screen.queryByLabelText(/confirm password/i)).not.toBeInTheDocument();
    expect(sessionStorage.getItem('reset-password-pending-email')).toBeNull();
  });
});
