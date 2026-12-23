import { customRender } from '@repo/testing/web';
import type { ZodTrack } from '@repo/contracts';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AudioProcessingStatus } from './AudioProcessingStatus';

const track = (status: 'pending' | 'processing' | 'complete' | 'failed') =>
  ({ audioFiles: [{ status }] }) as Pick<ZodTrack, 'audioFiles'>;

describe('AudioProcessingStatus', () => {
  it('counts ready tracks without a percentage while processing', () => {
    customRender(<AudioProcessingStatus tracks={[track('complete'), track('processing')]} />);

    const status = screen.getByTestId('audio-processing-status');
    expect(status).toHaveTextContent('Processing audio');
    expect(status).toHaveTextContent('1 of 2 tracks ready');
    expect(status).not.toHaveTextContent('%');
  });

  it('reports tracks that failed once nothing is left to process', () => {
    customRender(<AudioProcessingStatus tracks={[track('complete'), track('failed')]} />);

    expect(screen.getByRole('status')).toHaveTextContent("1 track couldn't be processed");
    expect(screen.getByRole('status')).toHaveTextContent(
      'Delete the failed track and add the file again.',
    );
  });

  it('speaks of several failed tracks in the plural', () => {
    customRender(<AudioProcessingStatus tracks={[track('failed'), track('failed')]} />);

    expect(screen.getByRole('status')).toHaveTextContent(
      "2 tracks couldn't be processed. Delete the failed tracks and add the files again.",
    );
  });

  it('renders nothing when every track is ready', () => {
    customRender(<AudioProcessingStatus tracks={[track('complete')]} />);

    expect(screen.queryByTestId('audio-processing-status')).not.toBeInTheDocument();
  });
});
