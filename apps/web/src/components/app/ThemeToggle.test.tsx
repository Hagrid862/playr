import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useTheme } from 'next-themes';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

vi.mock('next-themes', () => ({
  useTheme: vi.fn(),
}));

function mockTheme(theme: string | undefined) {
  vi.mocked(useTheme).mockReturnValue({
    theme,
    setTheme: mockSetTheme,
    themes: ['light', 'dark', 'system'],
  } as ReturnType<typeof useTheme>);
}

const mockSetTheme = vi.fn();

describe('ThemeToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTheme('system');
  });

  it('renders an accessible trigger button', () => {
    customRender(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Theme' })).toBeInTheDocument();
  });

  it('offers light, dark and system themes', async () => {
    const user = userEvent.setup();
    customRender(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Theme' }));

    expect(await screen.findByRole('menuitemradio', { name: 'Light' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'System' })).toBeInTheDocument();
  });

  it('marks the current theme as checked', async () => {
    mockTheme('dark');
    const user = userEvent.setup();
    customRender(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Theme' }));

    expect(await screen.findByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('menuitemradio', { name: 'Light' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it.each(['light', 'dark', 'system'])('sets the %s theme', async (value) => {
    mockTheme(value === 'system' ? 'dark' : 'system');
    const user = userEvent.setup();
    customRender(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Theme' }));
    const label = value[0].toUpperCase() + value.slice(1);
    await user.click(await screen.findByRole('menuitemradio', { name: label }));

    expect(mockSetTheme).toHaveBeenCalledWith(value);
  });

  it('treats a missing theme as system', async () => {
    mockTheme(undefined);
    const user = userEvent.setup();
    customRender(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Theme' }));

    expect(await screen.findByRole('menuitemradio', { name: 'System' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});
