import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { SearchScopeToggle } from './SearchScopeToggle';
import { useSearchPreferencesStore } from '@/stores/search-preferences.store';

// Mock the store
vi.mock('@/stores/search-preferences.store', () => ({
  useSearchPreferencesStore: vi.fn(),
}));

describe('SearchScopeToggle', () => {
  const setSearchScope = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useSearchPreferencesStore as any).mockReturnValue({
      setSearchScope,
    });
  });

  it('forces search scope to "library" on mount', () => {
    customRender(<SearchScopeToggle />);
    expect(setSearchScope).toHaveBeenCalledWith('library');
  });

  it('is not shown while the library is the only scope, as the button would do nothing', () => {
    customRender(<SearchScopeToggle className="flex" />);
    expect(screen.getByTestId('search-scope-toggle')).toHaveClass('hidden');
    expect(screen.getByTestId('search-scope-toggle')).not.toHaveClass('flex');
  });

  it('renders only the library scope button', () => {
    customRender(<SearchScopeToggle />);
    expect(screen.queryByTestId('scope-toggle-all')).not.toBeInTheDocument();
    expect(screen.getByTestId('scope-toggle-library')).toBeInTheDocument();
  });

  it('shows library scope as active (secondary variant)', () => {
    customRender(<SearchScopeToggle />);
    const libraryButton = screen.getByTestId('scope-toggle-library');
    expect(libraryButton.className).toMatch(/bg-secondary/);
    expect(libraryButton).not.toBeDisabled();
    expect(libraryButton).toHaveAttribute('aria-pressed', 'true');
  });
});
