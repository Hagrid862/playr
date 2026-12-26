import { createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { SyntheticEvent } from 'react';
import { useResendEmailVerificationCode, useVerifyEmail } from '@/hooks/api/auth';
import { useAuthStore } from '@/stores/auth.store';
import { useVerifyEmailForm } from '@/hooks/forms/useVerifyEmailForm';
import { VerifyEmailForm } from '@/components/auth/VerifyEmailForm';
import { z } from 'zod';
import { toast } from 'sonner';
import { AuthCard, AuthPage } from '@/components/auth/AuthCard';
import { focusFirstInvalidField } from '@/components/auth/focus-first-invalid-field';
import { useResendTimer } from '@/hooks/use-resend-timer';
import { ApiError } from '@/lib/api-error';
import { SignOutIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button.tsx';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

export const Route = createFileRoute('/auth/verify-email')({
  component: RouteComponent,
  validateSearch: z.object({
    email: z.string().optional().catch(undefined),
  }),

  beforeLoad: ({ search }) => {
    const { user, isAuthenticated } = useAuthStore.getState();

    if (!user) {
      throw redirect({ to: '/auth/login' });
    }

    if (isAuthenticated) {
      throw redirect({ to: '/app' });
    }

    // Opened without the address in the URL: take the one of the account waiting for the code.
    if (!search.email) {
      const email = user.emailAddresses?.[0]?.email;
      if (!email) throw redirect({ to: '/auth/login' });
      throw redirect({ to: '/auth/verify-email', search: { email }, replace: true });
    }
  },
});

const RESEND_COOLDOWN_KEY = 'verify-email-resend-available-at';
const RESEND_COOLDOWN_SECONDS = 60;

export function RouteComponent() {
  const navigate = useNavigate();
  const router = useRouter();
  const { email = '' } = Route.useSearch();
  const { logout } = useAuthStore();
  const { timeLeft: resendTimer, startTimer: startResendTimer } = useResendTimer(
    RESEND_COOLDOWN_KEY,
    RESEND_COOLDOWN_SECONDS,
  );

  const {
    mutateAsync: resendEmailVerificationCode,
    isPending: resendEmailVerificationCodeIsLoading,
  } = useResendEmailVerificationCode();

  const { mutateAsync: verifyEmail, isPending: verifyEmailIsLoading } = useVerifyEmail();

  const { formData, handleChange, handleBlur, handleSubmit, getFieldError } =
    useVerifyEmailForm(email);

  const onSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = handleSubmit();
    if (!data) {
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    try {
      const result = await verifyEmail(data);
      if (result.success) {
        useAuthStore.getState().setAuth(result.data.user, result.data.accessToken);
        await navigate({ to: '/' });
      } else {
        toast.error('Could not verify your email. Check the code and try again.');
      }
    } catch (err) {
      console.error('Failed to verify email', err);
    }
  };

  const onResendEmail = async () => {
    if (resendTimer > 0) return;

    try {
      await resendEmailVerificationCode({ email: formData.email });
      startResendTimer();
      toast.success(`We sent a new code to ${formData.email}.`);
    } catch (err) {
      console.error('Failed to resend email verification code', err);
      // A code was sent less than a minute ago: show the countdown (the toast comes from the
      // mutation's shared error handling).
      if (err instanceof ApiError && err.status === 429) {
        startResendTimer();
      }
    }
  };

  const handleLogout = async () => {
    logout();
    await router.invalidate();
    await navigate({ to: '/auth/login' });
  };

  return (
    <AuthPage>
      <AuthCard
        title="Verify your email"
        description={
          <>
            Enter the code we sent to{' '}
            <span className="font-medium text-foreground break-all">{formData.email}</span>.
          </>
        }
      >
        <VerifyEmailForm
          formData={formData}
          isVerifyEmailLoading={verifyEmailIsLoading}
          onSubmit={onSubmit}
          onChange={handleChange}
          onBlur={handleBlur}
          getFieldError={getFieldError}
          onResend={onResendEmail}
          isResendLoading={resendEmailVerificationCodeIsLoading}
          resendTimer={resendTimer}
        />
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={verifyEmailIsLoading}
              className="flex items-center justify-center gap-1 text-muted-foreground hover:text-primary"
            >
              <SignOutIcon />
              <span>Log out</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Log out?</AlertDialogTitle>
              <AlertDialogDescription>
                Logging out will reset your email verification progress. You&apos;ll need to verify
                your email again when you sign back in.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction
                onClick={handleLogout}
                variant="outline"
                size="sm"
                className="pointer-coarse:min-h-11"
              >
                <SignOutIcon />
                <span>Log out</span>
              </AlertDialogAction>
              <AlertDialogCancel variant="default" size="sm" className="pointer-coarse:min-h-11">
                Cancel
              </AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </AuthCard>
    </AuthPage>
  );
}
