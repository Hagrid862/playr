import { FormActions } from '@/components/form/FormActions';
import { PlaylistFormCover } from '@/components/playlists/PlaylistFormCover';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/form/TextField';
import {
  useCreateLibraryPlaylist,
  useUploadLibraryPlaylistCover,
} from '@/hooks/api/library-playlists/useLibraryPlaylistMutations';
import { ApiError } from '@/lib/api-error';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

export const Route = createFileRoute('/app/playlists/create')({
  component: RouteComponent,
});

function RouteComponent() {
  const navigate = useNavigate();
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const nameFieldRef = useRef<HTMLDivElement>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const filePreviewUrl = useObjectUrl(coverFile);
  const { mutateAsync: createPlaylist, isPending: isCreating } = useCreateLibraryPlaylist();
  const { mutateAsync: uploadCover, isPending: isUploading } = useUploadLibraryPlaylistCover();

  const showNameError = (message: string) => {
    setNameError(message);
    nameFieldRef.current?.querySelector('input')?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      showNameError('Enter a playlist name');
      return;
    }
    try {
      const res = await createPlaylist({ name: trimmed });
      const id = res.data.id;
      if (coverFile) {
        await uploadCover({ playlistId: id, file: coverFile });
      }
      toast.success('Playlist created');
      await navigate({ to: '/app/playlists/$playlistId', params: { playlistId: id } });
    } catch (err) {
      console.error(err);
      if (err instanceof ApiError && err.status === 409) {
        showNameError(err.message);
        return;
      }
      toast.error('Could not create playlist');
    }
  };

  const busy = isCreating || isUploading;

  const clearCoverSelection = () => {
    setCoverFile(null);
    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mx-auto flex w-full max-w-md flex-col gap-7 px-3 pb-6 pt-1 sm:px-4"
    >
      <div ref={nameFieldRef}>
        <TextField
          label="Name"
          placeholder="My playlist"
          value={name}
          error={nameError ?? undefined}
          onChange={(value) => {
            setName(value);
            setNameError(null);
          }}
          onBlur={() => {}}
          autoFocus
          className="pointer-coarse:[&_input]:h-11"
        />
      </div>

      <PlaylistFormCover
        id="playlist-cover"
        coverInputRef={coverInputRef}
        disabled={busy}
        displayUrl={filePreviewUrl}
        hasSavedCover={false}
        removalPending={false}
        hasNewFile={Boolean(coverFile)}
        onPickFiles={(f) => setCoverFile(f)}
        onDiscardNewFile={clearCoverSelection}
      />

      <FormActions>
        <Button asChild variant="secondary" type="button">
          <Link to="/app/playlists">Cancel</Link>
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Creating…' : 'Create playlist'}
        </Button>
      </FormActions>
    </form>
  );
}
