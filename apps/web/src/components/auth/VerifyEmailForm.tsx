import { SyntheticEvent } from 'react';
import type { FormData } from '@/hooks/forms/useVerifyEmailForm';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { ArrowsClockwiseIcon, CircleNotchIcon } from '@phosphor-icons/react';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { blurAfterClick } from '@/lib/blur-after-click';

interface VerifyEmailFormProps {
  formData: FormData;
  isValid: boolean;
  isVerifyEmailLoading: boolean;
  onSubmit: (e: SyntheticEvent<HTMLFormElement>) => void | Promise<void>;
  onChange: <K extends keyof FormData>(field: K, value: FormData[K]) => void;
  onBlur: (field: keyof FormData) => void;
  getFieldError: (field: keyof FormData) => string | undefined;
  onResend: () => void;
  isResendLoading: boolean;
  resendTimer: number;
}

export function VerifyEmailForm({
  formData,
  isValid,
  isVerifyEmailLoading,
  onSubmit,
  onChange,
  onBlur,
  getFieldError,
  onResend,
  isResendLoading,
  resendTimer = 0,
}: VerifyEmailFormProps) {
  const otpError = getFieldError('otpCode');

  return (
    <form onSubmit={onSubmit}>
      <Field data-invalid={!!otpError} className="grid gap-2">
        <FieldLabel htmlFor="otp-verification" className="text-center">
          Verification code
        </FieldLabel>
        <div className="flex justify-center">
          <InputOTP
            maxLength={8}
            id="otp-verification"
            autoFocus
            required
            inputMode="numeric"
            pattern={REGEXP_ONLY_DIGITS}
            value={formData.otpCode}
            onChange={(value) => onChange('otpCode', value)}
            onBlur={(e) => blurAfterClick(e.currentTarget, () => onBlur('otpCode'))}
            disabled={isVerifyEmailLoading}
          >
            <InputOTPGroup className="gap-1 *:data-[slot=input-otp-slot]:h-10 *:data-[slot=input-otp-slot]:w-8 sm:*:data-[slot=input-otp-slot]:h-12 sm:*:data-[slot=input-otp-slot]:w-10 *:data-[slot=input-otp-slot]:rounded-md *:data-[slot=input-otp-slot]:border *:data-[slot=input-otp-slot]:text-xl">
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
              <InputOTPSlot index={6} />
              <InputOTPSlot index={7} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        {otpError && <FieldError className="text-center">{otpError}</FieldError>}
      </Field>
      <div className="flex justify-end py-4">
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={onResend}
          disabled={isResendLoading || isVerifyEmailLoading || resendTimer > 0}
          className="text-muted-foreground hover:text-primary"
        >
          {isResendLoading ? (
            <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <ArrowsClockwiseIcon className="mr-2 h-4 w-4" />
          )}
          {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend code'}
        </Button>
      </div>
      <Button type="submit" className="w-full" disabled={!isValid || isVerifyEmailLoading}>
        {isVerifyEmailLoading ? (
          <>
            <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />
            Verifying...
          </>
        ) : (
          'Verify email'
        )}
      </Button>
    </form>
  );
}
