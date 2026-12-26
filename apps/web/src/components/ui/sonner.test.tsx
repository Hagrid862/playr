import { useMediaQuery } from '@/hooks/use-media-query';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from './sonner';

const sonnerProps = vi.fn();
vi.mock('sonner', () => ({
  Toaster: (props: object) => {
    sonnerProps(props);
    return null;
  },
}));
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: vi.fn() }));
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'dark' }) }));

describe('Toaster', () => {
  beforeEach(() => {
    sonnerProps.mockClear();
  });

  it('keeps the requested corner on wide screens', () => {
    vi.mocked(useMediaQuery).mockReturnValue(false);

    render(<Toaster position="top-right" />);

    expect(sonnerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ position: 'top-right' }),
    );
  });

  it('keeps toasts off the header on phones', () => {
    vi.mocked(useMediaQuery).mockReturnValue(true);

    render(<Toaster position="top-right" />);

    expect(sonnerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({ position: 'bottom-center' }),
    );
  });
});
