import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { LibraryNav } from './LibraryNav';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useLocation: () => ({ pathname: '/app/library/albums' }),
}));

describe('LibraryNav', () => {
  it('names every section with visible text', () => {
    customRender(<LibraryNav />);

    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      'Overview',
      'Artists',
      'Albums',
      'Songs',
      'Genres',
    ]);
    // No screen size hides a label and leaves only the icon.
    links.forEach((link) => expect(link.querySelector('span')?.className).toBe(''));
  });

  it('marks the current section', () => {
    customRender(<LibraryNav />);

    expect(screen.getByRole('link', { name: 'Albums' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Songs' })).not.toHaveAttribute('aria-current');
  });
});
