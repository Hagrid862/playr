import { AuthCard, AuthPage } from '@/components/auth/AuthCard';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { focusFirstInvalidField } from '@/components/auth/focus-first-invalid-field';
import { RegisterWelcomePanel } from '@/components/auth/RegisterWelcomePanel';
import { Button } from '@/components/ui/button';
import { useRegister } from '@/hooks/api/auth';
import { useRegisterForm } from '@/hooks/forms/useRegisterForm';
import { CircleNotchIcon } from '@phosphor-icons/react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { type SyntheticEvent } from 'react';
import { useAuthStore } from '@/stores/auth.store';

export const Route = createFileRoute('/auth/register')({
  component: RouteComponent,
});

export function RouteComponent() {
  const navigate = useNavigate();
  const { mutateAsync: registerUser, isPending: isLoading } = useRegister();

  const {
    formData,
    errors,
    isPasswordFocused,
    showPasswordError,
    handleChange,
    handleBlur,
    handleSubmit,
    getFieldError,
    setIsPasswordFocused,
  } = useRegisterForm();

  const onSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = handleSubmit();
    if (!data) focusFirstInvalidField(e.currentTarget);
    if (data) {
      try {
        const response = await registerUser(data);

        useAuthStore.getState().setUnauthenticatedUser(response.data.user);

        await navigate({
          to: '/auth/verify-email',
          search: { email: response.data.user.emailAddresses[0].email },
        });
      } catch (err) {
        console.error('Sign up failed', err);
      }
    }
  };

  return (
    <AuthPage
      showBackLink
      below={
        <Button variant="link" color="primary" asChild>
          <Link to="/auth/login">Already have an account? Sign in</Link>
        </Button>
      }
    >
      <AuthCard
        title="Create an account"
        description="Set up your account in seconds and start exploring music."
        aside={<RegisterWelcomePanel />}
        footer={
          <Button
            form="register-form"
            type="submit"
            color="primary"
            className="w-full"
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <CircleNotchIcon className="mr-2 h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              'Create account'
            )}
          </Button>
        }
      >
        <RegisterForm
          id="register-form"
          formData={formData}
          isPasswordFocused={isPasswordFocused}
          showPasswordError={showPasswordError}
          passwordError={errors.password}
          onSubmit={onSubmit}
          onChange={handleChange}
          onBlur={handleBlur}
          getFieldError={getFieldError}
          setIsPasswordFocused={setIsPasswordFocused}
        />
      </AuthCard>
    </AuthPage>
  );
}
