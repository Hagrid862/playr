import { useMutation } from '@tanstack/react-query';
import { LogoutRequest, LogoutResponse } from '@repo/contracts';
import { logout } from '@/hooks/api/auth/requests/logout';

export const useLogout = () => {
  return useMutation<LogoutResponse, Error, LogoutRequest>({
    mutationFn: logout,
    // The default mode pauses the mutation while offline, which would keep the user signed in.
    networkMode: 'always',
  });
};
