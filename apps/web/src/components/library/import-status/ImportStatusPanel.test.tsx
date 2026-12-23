import { customRender } from '@repo/testing/web';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ImportStatusPanel } from './ImportStatusPanel';
import type { ImportStatus, TracksImportState } from './useImportStatus';

function status(
  cover: ImportStatus['cover'],
  phase: TracksImportState['phase'],
  percent: number | null = null,
): ImportStatus {
  return { cover, tracks: { phase, count: 2, percent } };
}

const step = (id: 'cover' | 'upload' | 'processing') => screen.getByTestId(`import-step-${id}`);

describe('ImportStatusPanel', () => {
  it('shows the three steps separately', () => {
    customRender(<ImportStatusPanel status={status('uploading', 'pending')} />);

    expect(step('cover')).toHaveTextContent('Uploading…');
    expect(step('upload')).toHaveTextContent('2 files waiting');
    expect(step('processing')).toHaveTextContent('Starts after the upload');
  });

  it('shows a percentage and a bar only when the upload is measured', () => {
    const { rerender } = customRender(
      <ImportStatusPanel status={status('done', 'uploading', 40)} />,
    );

    expect(step('upload')).toHaveTextContent('Uploading 2 files… 40%');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();

    rerender(<ImportStatusPanel status={status('done', 'uploading', null)} />);

    expect(step('upload')).toHaveTextContent('Uploading 2 files…');
    expect(step('upload')).not.toHaveTextContent('%');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says it is waiting for the server once everything was sent', () => {
    customRender(<ImportStatusPanel status={status('done', 'uploading', 100)} />);

    expect(step('upload')).toHaveTextContent('2 files sent, waiting for the server…');
  });

  it('keeps a failed cover apart from a finished upload', () => {
    customRender(<ImportStatusPanel status={status('failed', 'done')} />);

    expect(step('cover')).toHaveAttribute('data-state', 'failed');
    expect(step('upload')).toHaveAttribute('data-state', 'done');
    expect(step('processing')).toHaveTextContent('Queued on the server');
  });

  it('announces the stage but not every percent', () => {
    customRender(<ImportStatusPanel status={status('done', 'uploading', 40)} />);

    expect(screen.getByText('Uploading 2 files…')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('40%')).toHaveAttribute('aria-hidden', 'true');
  });

  it('marks steps without anything to do', () => {
    customRender(<ImportStatusPanel status={status('none', 'none')} />);

    expect(step('cover')).toHaveTextContent('No cover selected');
    expect(step('upload')).toHaveTextContent('No audio files');
    expect(step('processing')).toHaveTextContent('Nothing to process');
  });

  it('does not promise processing after a failed upload', () => {
    customRender(<ImportStatusPanel status={status('done', 'failed')} />);

    expect(step('upload')).toHaveTextContent('Upload failed');
    expect(step('processing')).toHaveTextContent('Not started');
  });
});
