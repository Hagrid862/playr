import { useLogout } from '@/hooks/api/auth/useLogout';
import { getSessionSignal } from '@/lib/session-boundary';
import { useAuthStore } from '@/stores/auth.store';
import { useNavigate } from '@tanstack/react-router';

/** Ends the session and opens the sign-in page, even when the server cannot be told. */
export function useSignOut() {
  const navigate = useNavigate();
  const { logout } = useAuthStore();
  const { mutateAsync: logoutRequest, isPending } = useLogout();

  const signOut = async () => {
    const session = getSessionSignal();
    try {
      await logoutRequest({});
    } catch (err) {
      console.error('Failed to log out', err);
    } finally {
      if (!session.aborted) {
        logout();
        await navigate({ to: '/auth/login', replace: true });
      }
    }
  };

  return { signOut, isSigningOut: isPending };
}
