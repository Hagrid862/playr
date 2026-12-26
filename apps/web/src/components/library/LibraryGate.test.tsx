import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-error';
import { useAuthStore } from '@/stores/auth.store';
import { LibraryGate } from './LibraryGate';

const { status } = vi.hoisted(() => ({
  status: {
    current: {
      library: { data: undefined as unknown, isPending: false, isPaused: false },
      error: null as Error | null,
    },
  },
}));

vi.mock('@/hooks/api/library/useLibraryStatus', () => ({
  useLibraryStatus: () => status.current,
}));
vi.mock('@/components/app/home/HomeCreateLibrary', () => ({
  HomeCreateLibrary: () => <button type="button">Create Library</button>,
}));

function renderGate() {
  customRender(
    <LibraryGate>
      <p>screen content</p>
    </LibraryGate>,
  );
}

describe('LibraryGate', () => {
  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: true });
    status.current = { library: { data: {}, isPending: false, isPaused: false }, error: null };
  });

  it('shows the screen when the account has a library', () => {
    renderGate();

    expect(screen.getByText('screen content')).toBeInTheDocument();
  });

  it('waits before it knows', () => {
    status.current = {
      library: { data: undefined, isPending: true, isPaused: false },
      error: null,
    };
    renderGate();

    expect(screen.getByRole('status')).toHaveTextContent('Loading your library…');
    expect(screen.queryByText('screen content')).not.toBeInTheDocument();
  });

  it('offers to create the missing library instead of the screen', () => {
    status.current = {
      library: { data: undefined, isPending: false, isPaused: false },
      error: new ApiError(404, 'Not Found', {}),
    };
    renderGate();

    expect(screen.getByRole('button', { name: 'Create Library' })).toBeInTheDocument();
    expect(screen.queryByText('screen content')).not.toBeInTheDocument();
  });

  it.each([
    ['another error', new ApiError(500, 'Server Error', {}), false],
    ['being offline', null, true],
  ])('leaves %s to the screen', (_case, error, isPaused) => {
    status.current = { library: { data: undefined, isPending: isPaused, isPaused }, error };
    renderGate();

    expect(screen.getByText('screen content')).toBeInTheDocument();
  });

  it('keeps the screen for a guest', () => {
    useAuthStore.setState({ isAuthenticated: false });
    status.current = {
      library: { data: undefined, isPending: true, isPaused: false },
      error: null,
    };
    renderGate();

    expect(screen.getByText('screen content')).toBeInTheDocument();
  });
});
