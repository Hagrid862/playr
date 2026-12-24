import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import {
  emitFavoriteStateSync,
  firePlaybackCommand,
  listPlaybackDevices,
  setActivePlaybackDevice,
} from '@/lib/playback/sync/playback-sync';
import { cn } from '@/lib/utils';
import { usePlayerStore } from '@/stores/player-store/player.store';
import { isLocalActiveDevice } from '@/stores/player-store/player-store.utils';
import {
  CheckIcon,
  DevicesIcon,
  DotsThreeIcon,
  QueueIcon,
  QuotesIcon,
  SparkleIcon,
  SpeakerHighIcon,
  StarIcon,
} from '@phosphor-icons/react';
import { StreamAudioQuality } from '@repo/contracts';
import { useState } from 'react';
import { toast } from 'sonner';
import { featureFlags } from '@/lib/feature-flags';
import { useCanSetVolume } from './use-can-set-volume';

export function PlayerActions() {
  const [isDevicePopoverOpen, setIsDevicePopoverOpen] = useState(false);
  const canSetVolume = useCanSetVolume();
  const {
    volume,
    setVolume,
    isQueueOpen,
    setQueueOpen,
    sidebarView,
    setSidebarView,
    quality,
    setQuality,
    availableQualities,
    playbackDevices,
    activeDeviceId,
    localPlaybackDeviceId,
    currentTrack,
    playbackVersion,
    playbackFavorited,
  } = usePlayerStore();

  const hasLossless = availableQualities.includes(StreamAudioQuality.lossless);
  // Volume is shared playback state: a device that cannot set its own can still set another's.
  const showVolume =
    canSetVolume ||
    (!!activeDeviceId && !isLocalActiveDevice(activeDeviceId, localPlaybackDeviceId));

  return (
    <div
      className="flex h-14 items-center gap-0.5 px-2 py-2.5 bg-surface border border-foreground/8 shadow-lg min-w-auto"
      style={{ borderRadius: '0.5rem 2rem 2rem 0.5rem' }}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            aria-label="More Player Actions"
            className="text-foreground/40 hover:text-foreground active:scale-95 h-9 w-9 pointer-coarse:size-11"
          >
            <DotsThreeIcon size={20} weight="bold" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="top"
          className="w-48 bg-surface border-foreground/10 text-foreground"
        >
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="pointer-coarse:min-h-11 gap-2 focus:bg-foreground/10 data-[state=open]:bg-foreground/10">
              <SpeakerHighIcon size={16} />
              <span>Audio Quality</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48 bg-surface border-foreground/10 text-foreground">
              <DropdownMenuCheckboxItem
                checked={quality === 'auto'}
                className="pointer-coarse:min-h-11"
                onCheckedChange={() => setQuality('auto')}
              >
                Auto
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={quality === StreamAudioQuality.lossless}
                onCheckedChange={() => setQuality(StreamAudioQuality.lossless)}
                disabled={!hasLossless}
                className="pointer-coarse:min-h-11 text-amber-700 dark:text-amber-400 focus:text-amber-500 focus:bg-amber-500/10 data-disabled:opacity-50"
              >
                <div className="flex items-center gap-2">
                  Lossless
                  <SparkleIcon size={14} weight="fill" />
                </div>
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={quality === StreamAudioQuality.high}
                onCheckedChange={() =>
                  availableQualities.includes(StreamAudioQuality.high) &&
                  setQuality(StreamAudioQuality.high)
                }
                disabled={!availableQualities.includes(StreamAudioQuality.high)}
                className="pointer-coarse:min-h-11"
              >
                High
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={quality === StreamAudioQuality.standard}
                onCheckedChange={() =>
                  availableQualities.includes(StreamAudioQuality.standard) &&
                  setQuality(StreamAudioQuality.standard)
                }
                disabled={!availableQualities.includes(StreamAudioQuality.standard)}
                className="pointer-coarse:min-h-11"
              >
                Standard
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem
                checked={quality === StreamAudioQuality.low}
                onCheckedChange={() =>
                  availableQualities.includes(StreamAudioQuality.low) &&
                  setQuality(StreamAudioQuality.low)
                }
                disabled={!availableQualities.includes(StreamAudioQuality.low)}
                className="pointer-coarse:min-h-11"
              >
                Low
              </DropdownMenuCheckboxItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Favorite"
        aria-pressed={playbackFavorited === 'favorited'}
        disabled={!currentTrack || playbackVersion === 0}
        className={cn(
          'active:scale-95 h-9 w-9 pointer-coarse:size-11',
          playbackFavorited === 'favorited'
            ? 'text-emerald-700 dark:text-emerald-400 hover:text-emerald-300'
            : 'text-foreground/40 hover:text-foreground',
        )}
        onClick={async () => {
          if (!currentTrack || playbackVersion === 0) return;
          const prev = playbackFavorited;
          const next = prev === 'favorited' ? 'not-set' : 'favorited';
          usePlayerStore.setState({ playbackFavorited: next });
          try {
            await emitFavoriteStateSync(next);
          } catch (e) {
            console.error(e);
            usePlayerStore.setState({ playbackFavorited: prev });
            toast.error('Could not update favorite');
          }
        }}
      >
        <StarIcon size={20} weight={playbackFavorited === 'favorited' ? 'fill' : 'regular'} />
      </Button>
      {featureFlags.lyrics && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="Lyrics"
          className={cn(
            'text-foreground/40 hover:text-foreground active:scale-95 h-9 w-9 pointer-coarse:size-11',
            isQueueOpen && sidebarView === 'lyrics' && 'text-foreground bg-foreground/10',
          )}
          onClick={() => {
            if (isQueueOpen && sidebarView === 'lyrics') {
              setQueueOpen(false);
            } else {
              setSidebarView('lyrics');
              setQueueOpen(true);
            }
          }}
        >
          <QuotesIcon size={20} />
        </Button>
      )}
      <Button
        size="icon"
        variant="ghost"
        aria-label="Queue"
        className={cn(
          'text-foreground/40 hover:text-foreground active:scale-95 h-9 w-9 pointer-coarse:size-11',
          isQueueOpen && sidebarView === 'queue' && 'text-foreground bg-foreground/10',
        )}
        onClick={() => {
          if (isQueueOpen && sidebarView === 'queue') {
            setQueueOpen(false);
          } else {
            setSidebarView('queue');
            setQueueOpen(true);
          }
        }}
      >
        <QueueIcon size={20} />
      </Button>

      <Popover
        open={isDevicePopoverOpen}
        onOpenChange={(open) => {
          setIsDevicePopoverOpen(open);
          if (open) {
            firePlaybackCommand(listPlaybackDevices(), 'listPlaybackDevices');
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            aria-label={showVolume ? 'Volume' : 'Playback devices'}
            className="text-foreground/40 hover:text-foreground active:scale-95 h-9 w-9 pointer-coarse:size-11 ml-1"
          >
            {showVolume ? <SpeakerHighIcon size={20} /> : <DevicesIcon size={20} />}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="end"
          className="w-72 bg-surface/95 backdrop-blur-xl border-foreground/10 p-3 mb-2 shadow-[0_10px_40px_rgba(0,0,0,0.5)]"
          sideOffset={16}
        >
          <div className="mb-2">
            <div className="text-xs font-medium text-foreground/70 mb-2">Play on</div>
            <div className="space-y-1">
              {playbackDevices.length === 0 ? (
                <div className="text-xs text-foreground/40 px-2 py-1">No devices connected</div>
              ) : (
                playbackDevices.map((device) => (
                  <button
                    key={device.id}
                    type="button"
                    className={cn(
                      'w-full flex items-center justify-between rounded-md px-2 py-1.5 pointer-coarse:min-h-11 text-sm transition-colors',
                      device.id === activeDeviceId
                        ? 'bg-foreground/10 text-foreground'
                        : 'text-foreground/70 hover:text-foreground hover:bg-foreground/5',
                    )}
                    onClick={() => {
                      if (device.id === activeDeviceId) return;
                      firePlaybackCommand(
                        setActivePlaybackDevice(device.id),
                        'setActivePlaybackDevice',
                      );
                    }}
                  >
                    <span className="truncate">
                      {device.isCurrentDevice ? 'Web player (this device)' : device.name}
                    </span>
                    {device.id === activeDeviceId ? <CheckIcon size={14} /> : null}
                  </button>
                ))
              )}
            </div>
          </div>
          {showVolume && (
            <>
              <div className="h-px bg-foreground/10 my-2" />
              <div className="text-xs font-medium text-foreground/70 mb-2">Volume</div>
              <Slider
                value={volume * 100}
                min={0}
                max={100}
                aria-label="Volume level"
                keyboardStep={5}
                onChange={(val) => setVolume(val / 100)}
              />
            </>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
