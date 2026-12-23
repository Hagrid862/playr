import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { SyntheticEvent, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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

export function RouteComponent() {
  const [showRecoverCard, setShowRecoverCard] = useState(false);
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
    isFormValid: forgotPasswordIsFormValid,
    setTouched: forgotPasswordSetTouched,
    handleChange: forgotPasswordHandleChange,
    handleBlur: forgotPasswordHandleBlur,
    handleSubmit: forgotPasswordHandleSubmit,
    getFieldError: forgotPasswordGetFieldError,
  } = useForgotPasswordForm();

  const {
    formData: recoverPasswordFormData,
    isFormValid: recoverPasswordIsFormValid,
    isPasswordFocused,
    setIsPasswordFocused,
    setTouched: recoverPasswordSetTouched,
    handleChange: recoverPasswordHandleChange,
    handleBlur: recoverPasswordHandleBlur,
    handleSubmit: recoverPasswordHandleSubmit,
    getFieldError: recoverPasswordGetFieldError,
  } = useRecoverPasswordForm();

  const onForgotPasswordSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = forgotPasswordHandleSubmit();
    if (!data) return;

    try {
      await forgotPassword(data);
      recoverPasswordHandleChange('email', data.email);
      startResendTimer();
      setShowRecoverCard(true);
    } catch {
      toast.error(RESET_REQUEST_ERROR);
    }
  };

  const onRecoverPasswordSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = recoverPasswordHandleSubmit();
    if (!data) return;

    try {
      await recoverPassword(data);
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
    <div className="flex flex-col min-h-screen items-center justify-center bg-background p-4">
      {!showRecoverCard ? (
        <Card className="w-1/6 min-w-sm">
          <CardHeader className="w-full">
            <CardTitle className="text-2xl w-full whitespace-nowrap">
              Recover your password
            </CardTitle>
            <CardDescription className="py-2 w-full">
              Enter your email address to request a reset code.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <ForgotPasswordForm
              formData={forgotPasswordFormData}
              isValid={forgotPasswordIsFormValid}
              resendTimer={resendTimer}
              isLoading={forgotPasswordIsLoading}
              onSubmit={onForgotPasswordSubmit}
              onChange={forgotPasswordHandleChange}
              onBlur={forgotPasswordHandleBlur}
              getFieldError={forgotPasswordGetFieldError}
            />
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center! gap-2"
              onClick={() => window.history.back()}
            >
              <ArrowLeftIcon size={20} />
              Cancel
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card className="w-1/5 min-w-sm">
          <CardHeader className="w-full">
            <CardTitle className="text-2xl w-full whitespace-nowrap">Reset your password</CardTitle>
            <CardDescription className="py-2 w-full">
              {RESET_REQUEST_MESSAGE} Enter the code and your new password.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <RecoverPasswordForm
              formData={recoverPasswordFormData}
              isValid={recoverPasswordIsFormValid}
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
            <Button
              variant="outline"
              size="sm"
              className="w-full justify-center! gap-2"
              onClick={() => onGoBack()}
            >
              <ArrowLeftIcon size={20} />
              Go back
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
