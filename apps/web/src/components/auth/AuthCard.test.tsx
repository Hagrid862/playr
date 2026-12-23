import { customRender, customRenderWithRouter } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuthCard, AuthPage } from './AuthCard';

describe('AuthPage', () => {
  it('renders children and content below the card', () => {
    customRender(
      <AuthPage below={<span>Below</span>}>
        <span>Content</span>
      </AuthPage>,
    );

    expect(screen.getByText('Content')).toBeInTheDocument();
    expect(screen.getByText('Below')).toBeInTheDocument();
  });

  it('hides the back link by default', () => {
    customRender(
      <AuthPage>
        <span>Content</span>
      </AuthPage>,
    );

    expect(screen.queryByRole('link', { name: 'Back to Playr' })).not.toBeInTheDocument();
  });

  it('renders an accessible back link to the app', async () => {
    customRenderWithRouter(
      <AuthPage showBackLink>
        <span>Content</span>
      </AuthPage>,
    );

    const link = await screen.findByRole('link', { name: 'Back to Playr' });
    expect(link).toHaveAttribute('href', '/app');
  });
});

describe('AuthCard', () => {
  it('renders title, description, content and footer', () => {
    customRender(
      <AuthCard title="Sign in" description="Welcome back" footer={<button>Submit</button>}>
        <span>Fields</span>
      </AuthCard>,
    );

    expect(screen.getByText('Sign in')).toBeInTheDocument();
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByText('Fields')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeInTheDocument();
  });

  it('renders the side panel in the wide layout', () => {
    customRender(
      <AuthCard title="Create an account" aside={<aside>Welcome panel</aside>}>
        <span>Fields</span>
      </AuthCard>,
    );

    expect(screen.getByText('Welcome panel')).toBeInTheDocument();
    expect(screen.getByText('Fields')).toBeInTheDocument();
  });
});
