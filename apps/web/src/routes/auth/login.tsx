import { LoginForm } from '@/components/auth/LoginForm';
import { focusFirstInvalidField } from '@/components/auth/focus-first-invalid-field';
import { Button } from '@/components/ui/button';
import { AuthCard, AuthPage } from '@/components/auth/AuthCard';
import { useLogin } from '@/hooks/api/auth';
import { useLoginForm } from '@/hooks/forms/useLoginForm';
import { useAuthStore } from '@/stores/auth.store';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { SyntheticEvent } from 'react';

export const Route = createFileRoute('/auth/login')({
  component: RouteComponent,
});

export function RouteComponent() {
  const navigate = useNavigate();
  const { mutateAsync: loginUser, isPending: isLoading } = useLogin();
  const { formData, handleChange, handleBlur, handleSubmit, getFieldError } = useLoginForm();

  const onSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = handleSubmit();
    if (!data) focusFirstInvalidField(e.currentTarget);
    if (data) {
      try {
        const response = await loginUser(data);

        //different paths based on whether user primary email is verified
        if (response.data.outcome === 'authenticated') {
          // Persist auth data using store
          useAuthStore.getState().setAuth(response.data.user, response.data.accessToken);

          await navigate({ to: '/' });
        } else if (response.data.outcome === 'unauthenticated') {
          useAuthStore.getState().setUnauthenticatedUser(response.data.user);

          await navigate({
            to: '/auth/verify-email',
            search: { email: response.data.user.emailAddresses[0].email },
          });
        }
      } catch (err) {
        console.error('Sign in failed', err);
      }
    }
  };

  return (
    <AuthPage
      showBackLink
      below={
        <Button asChild variant="link" color="primary">
          <Link to="/auth/register">Don&apos;t have an account? Sign up</Link>
        </Button>
      }
    >
      <AuthCard
        title="Sign in to your account"
        description="Welcome back! Enter your email and password to continue."
      >
        <LoginForm
          formData={formData}
          isLoading={isLoading}
          onSubmit={onSubmit}
          onChange={handleChange}
          onBlur={handleBlur}
          getFieldError={getFieldError}
        />
      </AuthCard>
    </AuthPage>
  );
}
