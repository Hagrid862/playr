import { Button } from '@/components/ui/button';
import { UploadSimpleIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { HomeStatePanel } from './HomeStatePanel';

/** Shown while the library has no songs, so there is nothing to listen to yet. */
export function HomeFirstImport() {
  return (
    <HomeStatePanel
      icon={<UploadSimpleIcon className="size-10 text-muted-foreground" weight="duotone" />}
      title="Import your first music"
      description="Add audio files to create an album. Titles and artwork are read from the files."
    >
      <Button asChild size="lg" className="min-h-11">
        <Link to="/app/library/albums/create">Import music</Link>
      </Button>
    </HomeStatePanel>
  );
}
