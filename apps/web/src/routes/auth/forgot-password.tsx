import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { SyntheticEvent, useEffect, useState } from 'react';
import { AuthCard, AuthPage } from '@/components/auth/AuthCard';
import { focusFirstInvalidField } from '@/components/auth/focus-first-invalid-field';
import { useResendTimer } from '@/hooks/use-resend-timer';
import { useForgotPassword, useRecoverPassword } from '@/hooks/api/auth';
import { useForgotPasswordForm } from '@/hooks/forms/useForgotPasswordForm.ts';
import { useRecoverPasswordForm } from '@/hooks/forms/useRecoverPasswordForm.ts';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm.tsx';
import { RecoverPasswordForm } from '@/components/auth/RecoverPasswordForm.tsx';
import { Button } from '@/components/ui/button.tsx';
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-error';

export const Route = createFileRoute('/auth/forgot-password')({
  component: RouteComponent,
});

const RESEND_COOLDOWN_KEY = 'reset-password-code-resend-available-at';
const RESEND_COOLDOWN_SECONDS = 60;
const RESET_REQUEST_MESSAGE = 'If an account exists for this email, we will send a reset code.';
const RESET_REQUEST_ERROR = 'Could not request a reset code. Please try again.';
/** The address a code was asked for, so that a reload returns to where it is entered. */
const PENDING_EMAIL_KEY = 'reset-password-pending-email';

// Browsers can disable access to sessionStorage; the step is then lost on reload, as before.
function readPendingEmail(): string {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

function storePendingEmail(email: string) {
  try {
    if (email) sessionStorage.setItem(PENDING_EMAIL_KEY, email);
    else sessionStorage.removeItem(PENDING_EMAIL_KEY);
  } catch {
    // See above.
  }
}

export function RouteComponent() {
  const [pendingEmail] = useState(readPendingEmail);
  const [showRecoverCard, setShowRecoverCard] = useState(Boolean(pendingEmail));
  const navigate = useNavigate();
  const { timeLeft: resendTimer, startTimer: startResendTimer } = useResendTimer(
    RESEND_COOLDOWN_KEY,
    RESEND_COOLDOWN_SECONDS,
  );

  const { mutateAsync: forgotPassword, isPending: forgotPasswordIsLoading } = useForgotPassword();
  const { mutateAsync: recoverPassword, isPending: recoverPasswordIsLoading } =
    useRecoverPassword();

  const {
    formData: forgotPasswordFormData,
    setTouched: forgotPasswordSetTouched,
    handleChange: forgotPasswordHandleChange,
    handleBlur: forgotPasswordHandleBlur,
    handleSubmit: forgotPasswordHandleSubmit,
    getFieldError: forgotPasswordGetFieldError,
  } = useForgotPasswordForm();

  const {
    formData: recoverPasswordFormData,
    isPasswordFocused,
    setIsPasswordFocused,
    setTouched: recoverPasswordSetTouched,
    handleChange: recoverPasswordHandleChange,
    handleBlur: recoverPasswordHandleBlur,
    handleSubmit: recoverPasswordHandleSubmit,
    getFieldError: recoverPasswordGetFieldError,
  } = useRecoverPasswordForm();

  useEffect(() => {
    if (pendingEmail) recoverPasswordHandleChange('email', pendingEmail);
  }, [pendingEmail, recoverPasswordHandleChange]);

  const onForgotPasswordSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = forgotPasswordHandleSubmit();
    if (!data) {
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    try {
      await forgotPassword(data);
      recoverPasswordHandleChange('email', data.email);
      storePendingEmail(data.email);
      startResendTimer();
      setShowRecoverCard(true);
      toast.success(RESET_REQUEST_MESSAGE);
    } catch {
      toast.error(RESET_REQUEST_ERROR);
    }
  };

  const onRecoverPasswordSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = recoverPasswordHandleSubmit();
    if (!data) {
      focusFirstInvalidField(e.currentTarget);
      return;
    }

    try {
      await recoverPassword(data);
      storePendingEmail('');
      toast.success('Password updated. Sign in with your new password.');
      await navigate({ to: '/auth/login' });
    } catch (error) {
      toast.error(
        error instanceof ApiError && error.status === 400
          ? 'Invalid or expired reset code.'
          : 'Could not reset your password. Request a new code and try again.',
      );
    }
  };

  const onResendCode = async () => {
    if (resendTimer > 0) return;
    try {
      await forgotPassword({ email: recoverPasswordFormData.email });
      startResendTimer();
      toast.success(RESET_REQUEST_MESSAGE);
    } catch {
      toast.error(RESET_REQUEST_ERROR);
    }
  };

  const onGoBack = () => {
    storePendingEmail('');
    startResendTimer();
    setShowRecoverCard(false);

    // Reset first form with email
    forgotPasswordHandleChange('email', '');
    forgotPasswordSetTouched({ email: false });

    // Reset second form with otp code and new password
    recoverPasswordHandleChange('otpCode', '');
    recoverPasswordHandleChange('email', '');
    recoverPasswordHandleChange('newPassword', '');
    recoverPasswordHandleChange('confirmPassword', '');
    recoverPasswordSetTouched({
      otpCode: false,
      newPassword: false,
      email: false,
      confirmPassword: false,
    });
  };

  return (
    <AuthPage>
      {!showRecoverCard ? (
        <AuthCard
          title="Reset your password"
          description="Enter your email and we'll send you a code to reset your password."
        >
          <ForgotPasswordForm
            formData={forgotPasswordFormData}
            resendTimer={resendTimer}
            isLoading={forgotPasswordIsLoading}
            onSubmit={onForgotPasswordSubmit}
            onChange={forgotPasswordHandleChange}
            onBlur={forgotPasswordHandleBlur}
            getFieldError={forgotPasswordGetFieldError}
          />
          <Button variant="outline" size="sm" className="w-full gap-2" asChild>
            <Link to="/auth/login">
              <ArrowLeftIcon size={20} aria-hidden />
              Back to sign in
            </Link>
          </Button>
        </AuthCard>
      ) : (
        <AuthCard
          title="Set a new password"
          description={
            <>
              If an account exists for{' '}
              <span className="font-medium text-foreground break-all">
                {recoverPasswordFormData.email}
              </span>
              , we sent it a reset code. Enter the code and choose a new password.
            </>
          }
        >
          <RecoverPasswordForm
            formData={recoverPasswordFormData}
            isLoading={recoverPasswordIsLoading}
            onSubmit={onRecoverPasswordSubmit}
            onChange={recoverPasswordHandleChange}
            onBlur={recoverPasswordHandleBlur}
            getFieldError={recoverPasswordGetFieldError}
            onResend={onResendCode}
            isResendLoading={forgotPasswordIsLoading}
            resendTimer={resendTimer}
            isPasswordFocused={isPasswordFocused}
            setIsPasswordFocused={setIsPasswordFocused}
          />
          <Button variant="outline" size="sm" className="w-full gap-2" onClick={() => onGoBack()}>
            <ArrowLeftIcon size={20} aria-hidden />
            Use a different email
          </Button>
        </AuthCard>
      )}
    </AuthPage>
  );
}
