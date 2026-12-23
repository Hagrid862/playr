import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAuthStore } from '@/stores/auth.store';
import { userBuilder } from '@repo/testing';

// Mock constants
const mockVerifyEmail = vi.fn();
const mockResendEmail = vi.fn();
const mockNavigate = vi.fn();
const mockInvalidate = vi.fn();
const mockEmail = 'test@example.com';

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

vi.mock('@/hooks/api/auth', () => ({
  useVerifyEmail: () => ({
    mutateAsync: mockVerifyEmail,
    isPending: false,
  }),
  useResendEmailVerificationCode: () => ({
    mutateAsync: mockResendEmail,
    isPending: false,
  }),
}));

vi.mock('@/hooks/forms/useVerifyEmailForm', () => {
  return {
    useVerifyEmailForm: () => {
      const [data, setData] = useState({ email: mockEmail, otpCode: '' });

      return {
        formData: data,
        isFormValid: data.otpCode.length === 8,
        handleChange: (field: string, value: string) => {
          setData((prev) => ({ ...prev, [field]: value }));
        },
        handleBlur: vi.fn(),
        handleSubmit: () => {
          if (data.otpCode.length === 8) {
            return { ...data };
          }
          return null;
        },
        getFieldError: () => undefined,
      };
    },
  };
});

// Mock resend timer hook
vi.mock('@/hooks/use-resend-timer', () => {
  return {
    useResendTimer: () => {
      const [timeLeft, setTimeLeft] = useState(0);

      return {
        timeLeft,
        startTimer: () => setTimeLeft(60),
      };
    },
  };
});

// Mock TanStack Router
vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useRouter: () => ({
      invalidate: mockInvalidate,
    }),
  };
});

// Import component after mocks
import { RouteComponent, Route } from './verify-email';

describe('VerifyEmail Route', () => {
  const mockUser = userBuilder();

  beforeEach(() => {
    // input-otp starts timers that it never clears, even on unmount. Faked, they can be
    // dropped after each test instead of firing once jsdom is gone.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.clearAllMocks();
    useAuthStore.getState().logout();
    // Mock Route.useSearch before each test
    vi.spyOn(Route, 'useSearch').mockReturnValue({ email: mockEmail });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render the verify email page', async () => {
    useAuthStore.getState().setUnauthenticatedUser(mockUser);

    render(<RouteComponent />);

    expect(screen.getByText(/verify your email/i)).toBeInTheDocument();
    expect(screen.getByText(mockEmail)).toBeInTheDocument();
  });

  it('should handle successful verification', async () => {
    useAuthStore.getState().setUnauthenticatedUser(mockUser);
    const setAuthSpy = vi.spyOn(useAuthStore.getState(), 'setAuth');

    mockVerifyEmail.mockResolvedValueOnce({
      success: true,
      data: {
        user: mockUser,
        accessToken: 'new-token',
      },
    });

    render(<RouteComponent />);

    // Fill OTP code
    const otpInput = screen.getByLabelText(/verification code/i);
    fireEvent.change(otpInput, { target: { value: '12345678' } });

    // Submit form - use query method since button text changes when loading
    const buttons = screen.getAllByRole('button');
    const submitBtn = buttons.find((btn) => btn.getAttribute('type') === 'submit');
    fireEvent.click(submitBtn!);

    await waitFor(() => {
      expect(mockVerifyEmail).toHaveBeenCalledWith({
        email: mockEmail,
        otpCode: '12345678',
      });
      expect(setAuthSpy).toHaveBeenCalledWith(mockUser, 'new-token');
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/' });
    });
  });

  it('should handle resend code', async () => {
    useAuthStore.getState().setUnauthenticatedUser(mockUser);
    mockResendEmail.mockResolvedValueOnce({ success: true });

    render(<RouteComponent />);

    const resendBtn = screen.getByRole('button', { name: /resend code/i });
    fireEvent.click(resendBtn);

    await waitFor(() => {
      expect(mockResendEmail).toHaveBeenCalledWith({ email: mockEmail });
    });
    expect(mockToastSuccess).toHaveBeenCalledWith(`We sent a new code to ${mockEmail}.`);

    // After resend, the button should show the timer
    expect(screen.getByText(/resend in 60s/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resend in 60s/i })).toBeDisabled();
  });

  it('shows an error when the code is not accepted', async () => {
    useAuthStore.getState().setUnauthenticatedUser(mockUser);
    mockVerifyEmail.mockResolvedValueOnce({ success: false });

    render(<RouteComponent />);

    fireEvent.change(screen.getByLabelText(/verification code/i), {
      target: { value: '12345678' },
    });
    const submitBtn = screen
      .getAllByRole('button')
      .find((btn) => btn.getAttribute('type') === 'submit');
    fireEvent.click(submitBtn!);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith(
        'Could not verify your email. Check the code and try again.',
      );
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should handle logout via dialog', async () => {
    useAuthStore.getState().setUnauthenticatedUser(mockUser);
    const logoutSpy = vi.spyOn(useAuthStore.getState(), 'logout');

    render(<RouteComponent />);

    // Click trigger to open dialog
    const logoutTrigger = screen.getByRole('button', { name: /log out/i });
    fireEvent.click(logoutTrigger);

    // Dialog should be open
    expect(screen.getByText(/log out\?/i)).toBeInTheDocument();

    // Find all "Log out" buttons and click the one in the dialog (the confirmation button)
    const buttons = screen.getAllByRole('button', { name: /log out/i });
    // The first is the trigger button, the second is the action button in the dialog
    const confirmLogoutBtn = buttons[buttons.length - 1];

    fireEvent.click(confirmLogoutBtn);

    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalled();
      expect(mockInvalidate).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith({ to: '/auth/login' });
    });
  });
});

describe('VerifyEmail Route opened without the address', () => {
  const open = (search: { email?: string }) => {
    const beforeLoad = Route.options.beforeLoad as (context: { search: typeof search }) => void;
    try {
      beforeLoad({ search });
    } catch (redirected) {
      return (redirected as { options: Record<string, unknown> }).options;
    }
    return null;
  };

  const waiting = { ...userBuilder(), emailAddresses: [{ email: 'waiting@example.com' }] };

  afterEach(() => useAuthStore.setState({ user: null, isAuthenticated: false }));

  it('sends a visitor nobody is waiting for to sign in', () => {
    useAuthStore.setState({ user: null, isAuthenticated: false });

    expect(open({})).toMatchObject({ to: '/auth/login' });
  });

  it('takes the address of the account waiting for the code', () => {
    useAuthStore.setState({ user: waiting as never, isAuthenticated: false });

    expect(open({})).toMatchObject({
      to: '/auth/verify-email',
      search: { email: 'waiting@example.com' },
      replace: true,
    });
    expect(open({ email: 'waiting@example.com' })).toBeNull();
  });

  it('ignores an address that is not text', () => {
    const schema = Route.options.validateSearch as { parse: (search: unknown) => unknown };

    expect(schema.parse({ email: 42 })).toEqual({ email: undefined });
  });
});
