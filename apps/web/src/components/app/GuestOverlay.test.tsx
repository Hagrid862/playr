import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { GuestOverlay } from './GuestOverlay';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: any) => <a href={to}>{children}</a>,
}));

vi.mock('@phosphor-icons/react', () => ({
  PlayCircleIcon: () => <div data-testid="play-circle-icon" />,
}));

describe('GuestOverlay', () => {
  it('renders the branding and main text', () => {
    customRender(<GuestOverlay />);

    expect(screen.getByText('Playr')).toBeInTheDocument();
    expect(screen.getByText('Your music, your way')).toBeInTheDocument();
    expect(screen.getByText(/Stream your favorite songs/)).toBeInTheDocument();
    expect(screen.queryByText('Join now!')).not.toBeInTheDocument();
  });

  it('renders login and register links', () => {
    customRender(<GuestOverlay />);

    const getStartedLink = screen.getByRole('link', { name: /get started/i });
    const signInLink = screen.getByRole('link', { name: /sign in/i });

    expect(getStartedLink).toHaveAttribute('href', '/auth/register');
    expect(signInLink).toHaveAttribute('href', '/auth/login');
  });

  it('renders the logo icon', () => {
    customRender(<GuestOverlay />);
    expect(screen.getByTestId('play-circle-icon')).toBeInTheDocument();
  });

  it('is a modal dialog that keeps the keyboard on its two links', async () => {
    customRender(
      <>
        <a href="/app/library">Behind the overlay</a>
        <GuestOverlay />
      </>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Your music, your way' });
    const getStarted = screen.getByRole('link', { name: /get started/i });
    const signIn = screen.getByRole('link', { name: /sign in/i });

    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    // The app behind is hidden from assistive technology.
    expect(screen.queryByRole('link', { name: 'Behind the overlay' })).not.toBeInTheDocument();

    await userEvent.tab();
    expect(getStarted).toHaveFocus();
    await userEvent.tab();
    expect(signIn).toHaveFocus();
    await userEvent.tab();
    expect(getStarted).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
