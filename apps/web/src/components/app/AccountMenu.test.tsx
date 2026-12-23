import { userBuilder } from '@repo/testing';
import { customRender } from '@repo/testing/web';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth.store';
import { AccountMenu } from './AccountMenu';

const { logoutRequest, navigate } = vi.hoisted(() => ({
  logoutRequest: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@/hooks/api/auth/useLogout', () => ({
  useLogout: () => ({ mutateAsync: logoutRequest, isPending: false }),
}));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }));

const user = userBuilder({ firstName: 'Ada', lastName: 'Lovelace', username: 'ada' });

describe('AccountMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ user: user as never, isAuthenticated: true });
  });

  it('shows nothing to a guest', () => {
    useAuthStore.setState({ user: null, isAuthenticated: false });
    customRender(<AccountMenu />);

    expect(screen.queryByRole('button', { name: 'Account' })).not.toBeInTheDocument();
  });

  it.each([
    ['the server answers', () => logoutRequest.mockResolvedValueOnce({})],
    ['the server cannot be told', () => logoutRequest.mockRejectedValueOnce(new Error('offline'))],
  ])('says who is signed in and logs out when %s', async (_case, arrange) => {
    arrange();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const events = userEvent.setup();
    customRender(<AccountMenu />);

    await events.click(screen.getByRole('button', { name: 'Account' }));
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('@ada')).toBeInTheDocument();

    await events.click(screen.getByRole('menuitem', { name: 'Log out' }));

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/auth/login', replace: true }),
    );
    expect(logoutRequest).toHaveBeenCalledOnce();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
