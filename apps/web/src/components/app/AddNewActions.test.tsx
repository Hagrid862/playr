import { customRenderWithRouter } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AddNewActions } from './AddNewActions';

describe('AddNewActions', () => {
  it('lists one short action per thing that can be added', async () => {
    customRenderWithRouter(<AddNewActions />);

    expect(await screen.findByRole('heading', { name: 'Add New' })).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/app/library/albums/create',
      '/app/library/artists/create',
      '/app/playlists/create',
    ]);
    expect(screen.getByRole('link', { name: /^Album/ })).toBeInTheDocument();
  });
});
