import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetailHeader } from './DetailHeader';

describe('DetailHeader', () => {
  it('shows the kind, title, subtitle and only the facts that are known', () => {
    customRender(
      <DetailHeader
        kind="EP"
        title="Night Drive"
        facts={['4 songs', null, '2024']}
        subtitle="Some Artist"
        artwork={<span>cover</span>}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Night Drive' })).toBeInTheDocument();
    expect(screen.getByText('EP')).toBeInTheDocument();
    expect(screen.getByText('4 songs')).toBeInTheDocument();
    expect(screen.getByText('2024')).toBeInTheDocument();
    expect(screen.getByText('Some Artist')).toBeInTheDocument();
    expect(screen.getAllByText('-')).toHaveLength(2);
  });
});
