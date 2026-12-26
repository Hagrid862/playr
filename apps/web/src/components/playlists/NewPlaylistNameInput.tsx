import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useId } from 'react';

/** Name field of the "New playlist" dialogs, with its error under it. */
export function NewPlaylistNameInput({
  value,
  error,
  onChange,
}: {
  value: string;
  error: string | null;
  onChange: (value: string) => void;
}) {
  const errorId = useId();
  return (
    <div className="flex flex-col gap-2">
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Playlist name"
        aria-label="Playlist name"
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        className="pointer-coarse:h-11"
        autoFocus
      />
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
