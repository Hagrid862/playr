import { usePlayerStore } from '@/stores/player-store/player.store';
import type { PlaybackTrack } from '@repo/contracts';
import { customRender } from '@repo/testing/web';
import { UNKNOWN_ARTIST_LABEL } from '@/lib/display-constants';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SongCard } from './SongCard';

function getDefaultProps() {
  return {
    id: 'test-song-id',
    trackNumber: 1,
    title: 'Test Song',
    duration: 185,
    artists: [{ id: '1', name: 'Artist 1' }],
  };
}

describe('SongCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    it('renders song details correctly', () => {
      customRender(<SongCard {...getDefaultProps()} />);

      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.getByText('Test Song')).toBeInTheDocument();
      expect(screen.getByText('Artist 1')).toBeInTheDocument();
      expect(screen.getByText('3:05')).toBeInTheDocument();
    });

    it('renders explicit tag when explicit is true', () => {
      customRender(<SongCard {...getDefaultProps()} explicit />);
      expect(screen.getByText('E')).toBeInTheDocument();
    });

    it('does not render explicit tag when explicit is false or undefined', () => {
      customRender(<SongCard {...getDefaultProps()} />);
      expect(screen.queryByText('E')).not.toBeInTheDocument();
    });

    it('formats multiple artists correctly', () => {
      customRender(
        <SongCard
          {...getDefaultProps()}
          artists={[
            { id: '1', name: 'Artist 1' },
            { id: '2', name: 'Artist 2' },
          ]}
        />,
      );
      expect(screen.getByText('Artist 1, Artist 2')).toBeInTheDocument();
    });

    it('renders unknown artist label when artists are missing or empty', () => {
      const { rerender } = customRender(<SongCard {...getDefaultProps()} artists={undefined} />);
      expect(screen.getByText(UNKNOWN_ARTIST_LABEL)).toBeInTheDocument();

      rerender(<SongCard {...getDefaultProps()} artists={[]} />);
      expect(screen.getByText(UNKNOWN_ARTIST_LABEL)).toBeInTheDocument();
    });

    it('renders artwork thumbnail when artworkUrl is set', () => {
      const { container } = customRender(
        <SongCard {...getDefaultProps()} artworkUrl="https://example.com/cover.jpg" />,
      );
      const img = container.querySelector('img');
      expect(img).toBeInTheDocument();
      expect(img).toHaveAttribute('src', 'https://example.com/cover.jpg');
    });

    it('renders track number and play icon structure', () => {
      const { container } = customRender(<SongCard {...getDefaultProps()} onClick={vi.fn()} />);

      const trackNum = screen.getByText('1');
      expect(trackNum).toHaveClass('group-hover:hidden');

      const playIcon = container.querySelector('svg');
      expect(playIcon).toBeInTheDocument();
      expect(playIcon).toHaveClass('hidden', 'group-hover:block');
    });
  });

  describe('duration formatting', () => {
    it('formats with leading zero for seconds under 10', () => {
      customRender(<SongCard {...getDefaultProps()} duration={65} />);
      expect(screen.getByText('1:05')).toBeInTheDocument();
    });

    it('formats durations over 10 minutes', () => {
      customRender(<SongCard {...getDefaultProps()} duration={605} />);
      expect(screen.getByText('10:05')).toBeInTheDocument();
    });
  });

  describe('user interaction', () => {
    it('calls onClick when clicked', () => {
      const onClick = vi.fn();
      customRender(<SongCard {...getDefaultProps()} onClick={onClick} />);

      fireEvent.click(screen.getByText('Test Song'));
      expect(onClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('context menu', () => {
    it('calls onEdit with track id', async () => {
      const onEdit = vi.fn();
      customRender(<SongCard {...getDefaultProps()} onEdit={onEdit} />);

      fireEvent.contextMenu(screen.getByText('Test Song'));
      await waitFor(() => {
        expect(screen.getByText('Edit')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Edit'));
      expect(onEdit).toHaveBeenCalledWith('test-song-id');
    });

    it('calls onDelete with id and title', async () => {
      const onDelete = vi.fn();
      customRender(<SongCard {...getDefaultProps()} onDelete={onDelete} />);

      fireEvent.contextMenu(screen.getByText('Test Song'));
      await waitFor(() => {
        expect(screen.getByText('Delete')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Delete'));
      expect(onDelete).toHaveBeenCalledWith({ id: 'test-song-id', title: 'Test Song' });
    });

    it('calls onAddToQueue', async () => {
      const onAddToQueue = vi.fn();
      customRender(<SongCard {...getDefaultProps()} onAddToQueue={onAddToQueue} />);

      fireEvent.contextMenu(screen.getByText('Test Song'));
      await waitFor(() => {
        expect(screen.getByText('Add to Queue')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Add to Queue'));
      expect(onAddToQueue).toHaveBeenCalled();
    });

    it('calls onPlayNext', async () => {
      const onPlayNext = vi.fn();
      customRender(<SongCard {...getDefaultProps()} onPlayNext={onPlayNext} />);

      fireEvent.contextMenu(screen.getByText('Test Song'));
      await waitFor(() => {
        expect(screen.getByText('Play Next')).toBeInTheDocument();
      });
      fireEvent.click(screen.getByText('Play Next'));
      expect(onPlayNext).toHaveBeenCalled();
    });
  });

  describe('actions button', () => {
    it('opens the same menu as a right click, without playing the track', async () => {
      const onClick = vi.fn();
      const onAddToQueue = vi.fn();
      customRender(
        <SongCard {...getDefaultProps()} onClick={onClick} onAddToQueue={onAddToQueue} />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'More actions for Test Song' }));
      fireEvent.click(await screen.findByText('Add to Queue'));

      expect(onAddToQueue).toHaveBeenCalledOnce();
      expect(onClick).not.toHaveBeenCalled();
    });

    it('is left out of a row without actions', () => {
      customRender(<SongCard {...getDefaultProps()} onClick={vi.fn()} />);

      expect(screen.queryByRole('button', { name: /More actions/ })).not.toBeInTheDocument();
    });

    it('is not nested inside the clickable row', () => {
      customRender(<SongCard {...getDefaultProps()} onClick={vi.fn()} onEdit={vi.fn()} />);

      const button = screen.getByRole('button', { name: 'More actions for Test Song' });
      expect(button.parentElement?.closest('[role="button"]')).toBeNull();
    });
  });

  describe('active and playing', () => {
    afterEach(() => {
      usePlayerStore.setState({ currentTrack: null, isPlaying: false });
    });

    it('marks the row when isActive but paused', () => {
      customRender(<SongCard {...getDefaultProps()} isActive />);

      expect(screen.getByText('Test Song')).toHaveClass('text-primary');
      expect(screen.getByText('Paused')).toBeInTheDocument();
      expect(screen.queryByText('1')).not.toBeInTheDocument();

      const container = screen.getByText('Test Song').closest('.group');
      expect(container).toHaveClass('bg-foreground/10');
      expect(container).toHaveAttribute('aria-current', 'true');
    });

    it('announces playback when isActive and isPlaying', () => {
      customRender(<SongCard {...getDefaultProps()} isActive isPlaying />);

      expect(screen.queryByText('1')).not.toBeInTheDocument();
      expect(screen.getByTestId('playing-indicator')).toHaveAttribute('data-playing', 'true');
      expect(screen.getByText('Now playing')).toBeInTheDocument();
    });

    it('marks itself when the player has its track loaded', () => {
      usePlayerStore.setState({
        currentTrack: { id: 'test-song-id' } as PlaybackTrack,
        isPlaying: true,
      });

      customRender(<SongCard {...getDefaultProps()} />);

      expect(screen.getByText('Now playing')).toBeInTheDocument();
    });

    it('stays unmarked when another track is loaded', () => {
      usePlayerStore.setState({
        currentTrack: { id: 'other-song' } as PlaybackTrack,
        isPlaying: true,
      });

      customRender(<SongCard {...getDefaultProps()} />);

      expect(screen.queryByTestId('playing-indicator')).not.toBeInTheDocument();
    });
  });

  describe('static rows', () => {
    it('does not look clickable without a click handler', () => {
      customRender(<SongCard {...getDefaultProps()} />);

      const row = screen.getByText('Test Song').closest('.group');
      expect(row).not.toHaveClass('cursor-pointer');
      expect(row).not.toHaveAttribute('role', 'button');
    });
  });

  describe('processing and failed', () => {
    it('renders Spinner and blocks interaction when isProcessing', () => {
      const onClick = vi.fn();
      customRender(<SongCard {...getDefaultProps()} isProcessing onClick={onClick} />);

      expect(screen.getByLabelText('Processing')).toBeInTheDocument();
      expect(screen.getByText('Test Song').closest('.group')).toHaveClass(
        'opacity-60',
        'cursor-not-allowed',
      );

      fireEvent.click(screen.getByText('Test Song'));
      expect(onClick).not.toHaveBeenCalled();
    });

    it('renders WarningIcon and blocks interaction when isFailed', () => {
      const onClick = vi.fn();
      customRender(<SongCard {...getDefaultProps()} isFailed onClick={onClick} />);

      expect(screen.getByLabelText('Processing failed')).toBeInTheDocument();
      expect(screen.getByText('Test Song').closest('.group')).toHaveClass(
        'opacity-60',
        'cursor-not-allowed',
      );

      fireEvent.click(screen.getByText('Test Song'));
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('activating the current track', () => {
    const resume = vi.fn();

    beforeEach(() => {
      usePlayerStore.setState({
        currentTrack: { id: 'test-song-id' } as PlaybackTrack,
        isPlaying: false,
        resume,
      });
    });

    afterEach(() => {
      usePlayerStore.setState(usePlayerStore.getInitialState(), true);
    });

    it('resumes a paused track instead of starting it again', () => {
      const onClick = vi.fn();
      customRender(<SongCard {...getDefaultProps()} onClick={onClick} />);

      fireEvent.click(screen.getByText('Test Song'));

      expect(resume).toHaveBeenCalledOnce();
      expect(onClick).not.toHaveBeenCalled();
    });

    it('starts the track when another one is paused', () => {
      const onClick = vi.fn();
      customRender(<SongCard {...getDefaultProps()} id="other" onClick={onClick} />);

      fireEvent.click(screen.getByText('Test Song'));

      expect(onClick).toHaveBeenCalledOnce();
      expect(resume).not.toHaveBeenCalled();
    });
  });
});
