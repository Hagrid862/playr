import { useRef } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';

export type FilterSection = 'general' | 'artist' | 'album' | 'track' | 'playlist';

interface SearchFiltersProps {
  search: any;
  navigate: any;
  visibleSections?: FilterSection[];
}

export function SearchFilters({
  search,
  navigate,
  visibleSections = ['general', 'artist', 'album', 'track', 'playlist'],
}: SearchFiltersProps) {
  const isSectionVisible = (section: FilterSection) => visibleSections.includes(section);

  // The duration last sent during the current drag or key press, if one is under way. Its
  // first change adds a history entry and the rest replace it, so Back undoes the gesture.
  const durationGesture = useRef<number | null>(null);
  const endDurationGesture = () => {
    durationGesture.current = null;
  };

  return (
    <div
      data-testid="search-filters"
      className="p-6 bg-surface/50 border border-foreground/10 rounded-xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 animate-in slide-in-from-top-2 duration-200 w-min-xl"
    >
      {/* General Filter */}
      {isSectionVisible('general') && (
        <div className="flex flex-col gap-3" data-testid="filter-section-general">
          <span className="text-xs font-semibold text-muted-foreground">General</span>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2 pointer-coarse:min-h-11">
              <Checkbox
                id="verified-only"
                data-testid="filter-checkbox-verified"
                className="pointer-coarse:after:-inset-3.5"
                checked={
                  !!(
                    search.filters?.artist?.verified ||
                    search.filters?.track?.verified ||
                    search.filters?.album?.verified
                  )
                }
                onCheckedChange={(checked) =>
                  navigate({
                    search: (prev: any) => ({
                      ...prev,
                      page: 1,
                      filters: {
                        ...prev.filters,
                        artist: {
                          ...prev.filters?.artist,
                          verified: checked === true ? true : undefined,
                        },
                        track: {
                          ...prev.filters?.track,
                          verified: checked === true ? true : undefined,
                        },
                        album: {
                          ...prev.filters?.album,
                          verified: checked === true ? true : undefined,
                        },
                      },
                    }),
                  })
                }
              />
              <Label
                htmlFor="verified-only"
                className="cursor-pointer hover:text-foreground text-sm pointer-coarse:min-h-11 pointer-coarse:flex-1"
              >
                Verified Only
              </Label>
            </div>
            <div className="flex items-center gap-2 pointer-coarse:min-h-11">
              <Checkbox
                id="no-explicit"
                data-testid="filter-checkbox-explicit"
                className="pointer-coarse:after:-inset-3.5"
                checked={search.filters?.track?.explicit === false}
                onCheckedChange={(checked) =>
                  navigate({
                    search: (prev: any) => ({
                      ...prev,
                      page: 1,
                      filters: {
                        ...prev.filters,
                        track: {
                          ...prev.filters?.track,
                          explicit: checked === true ? false : undefined,
                        },
                      },
                    }),
                  })
                }
              />
              <Label
                htmlFor="no-explicit"
                className="cursor-pointer hover:text-foreground text-sm pointer-coarse:min-h-11 pointer-coarse:flex-1"
              >
                No Explicit Content
              </Label>
            </div>
          </div>
        </div>
      )}

      {/* Track Filters */}
      {isSectionVisible('track') &&
        (!search.filters?.categories || search.filters.categories.includes('track')) && (
          <div className="flex flex-col gap-3" data-testid="filter-section-track">
            <span className="text-xs font-semibold text-muted-foreground">Track Filters</span>
            <div className="space-y-2">
              <div className="text-xs text-muted-foreground flex justify-between">
                <span>Duration (s)</span>
                <span>{search.filters?.track?.durationTo || 1200}s</span>
              </div>
              <Slider
                className="pointer-coarse:h-11"
                value={search.filters?.track?.durationTo || 1200}
                min={0}
                max={1200}
                step={10}
                onChange={(val) => {
                  const current =
                    durationGesture.current ?? (search.filters?.track?.durationTo || 1200);
                  if (val === current) return;
                  navigate({
                    replace: durationGesture.current !== null,
                    search: (prev: any) => ({
                      ...prev,
                      page: 1,
                      filters: {
                        ...prev.filters,
                        track: { ...prev.filters?.track, durationTo: val },
                      },
                    }),
                  });
                  durationGesture.current = val;
                }}
                onPointerUp={endDurationGesture}
                // Only here: in the slider itself it would also commit a player seek.
                onPointerCancel={endDurationGesture}
                onKeyUp={endDurationGesture}
                onBlur={endDurationGesture}
              />
            </div>
          </div>
        )}

      {/* Album Filters */}
      {isSectionVisible('album') &&
        (!search.filters?.categories || search.filters.categories.includes('album')) && (
          <div className="flex flex-col gap-3" data-testid="filter-section-album">
            <span className="text-xs font-semibold text-muted-foreground">Album Type</span>
            <Select
              data-testid="filter-select-album-type"
              value={search.filters?.album?.type || 'none'}
              onValueChange={(val) =>
                navigate({
                  search: (prev: any) => ({
                    ...prev,
                    page: 1,
                    filters: {
                      ...prev.filters,
                      album: {
                        ...prev.filters?.album,
                        type: val === 'none' ? undefined : (val as any),
                      },
                    },
                  }),
                })
              }
            >
              <SelectTrigger className="w-full bg-surface border-foreground/10 pointer-coarse:data-[size=default]:h-11">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">All Types</SelectItem>
                <SelectItem value="album">Album</SelectItem>
                <SelectItem value="single">Single</SelectItem>
                <SelectItem value="ep">EP</SelectItem>
                <SelectItem value="compilation">Compilation</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
    </div>
  );
}
