import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CardGridSkeleton, DetailPageSkeleton } from './LoadingSkeletons';

describe('LoadingSkeletons', () => {
  it('announces the card grid loading state', () => {
    customRender(<CardGridSkeleton label="Loading albums" count={3} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading albums');
    expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(9);
  });

  it('announces the detail page loading state', () => {
    customRender(<DetailPageSkeleton label="Loading album" />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading album');
  });
});
