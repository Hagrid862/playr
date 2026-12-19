import { LoginForm } from '@/components/auth/LoginForm';
import { Button } from '@/components/ui/button';
import { AuthCard, AuthPage } from '@/components/auth/AuthCard';
import { useLogin } from '@/hooks/api/auth';
import { useLoginForm } from '@/hooks/forms/useLoginForm';
import { useAuthStore } from '@/stores/auth.store';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { SyntheticEvent } from 'react';
import { toast } from 'sonner';

export const Route = createFileRoute('/auth/login')({
  component: RouteComponent,
});

export function RouteComponent() {
  const navigate = useNavigate();
  const { mutateAsync: loginUser, isPending: isLoading } = useLogin();
  const { formData, isFormValid, handleChange, handleBlur, handleSubmit, getFieldError } =
    useLoginForm();

  const onSubmit = async (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = handleSubmit();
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
        const message = err instanceof Error ? err.message : String(err);
        console.error('Login failed', err);
        toast.error(message);
      }
    }
  };

  return (
    <AuthPage
      showBackLink
      below={
        <Button asChild variant="link" color="primary">
          <Link to="/auth/register">Don&apos;t have an account? Sign up!</Link>
        </Button>
      }
    >
      <AuthCard
        title="Login to your account"
        description="Welcome back! Please enter your credentials to access your account."
      >
        <LoginForm
          formData={formData}
          isLoading={isLoading}
          isValid={isFormValid}
          onSubmit={onSubmit}
          onChange={handleChange}
          onBlur={handleBlur}
          getFieldError={getFieldError}
        />
      </AuthCard>
    </AuthPage>
  );
}
