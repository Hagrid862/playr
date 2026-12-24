import { cn } from '@/lib/utils';
import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Title, artists and album in the full player. It takes the height the controls leave and
 * scrolls when the names are longer than that, fading out where there is more to read.
 */
export function PlayerTrackDetails({
  trackId,
  children,
}: {
  trackId?: string;
  children: ReactNode;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [isScrollable, setIsScrollable] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const measure = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const hidden = scroller.scrollHeight - scroller.clientHeight;
    setIsScrollable(hidden > 1);
    setHasMore(hidden - scroller.scrollTop > 1);
  };

  useEffect(() => {
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    // The box changes with the screen, the content with the track.
    if (scrollerRef.current) observer.observe(scrollerRef.current);
    if (contentRef.current) observer.observe(contentRef.current);
    return () => observer.disconnect();
  }, []);

  // A new track is read from the top. Scrolled here rather than by remounting the children,
  // which would throw keyboard focus out of the player.
  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
    measure();
  }, [trackId]);

  return (
    <div
      ref={scrollerRef}
      onScroll={measure}
      // Reachable by keyboard only while there is something to scroll.
      {...(isScrollable && { role: 'region', 'aria-label': 'Track details', tabIndex: 0 })}
      className={cn(
        'min-h-16 shrink overflow-y-auto overscroll-contain rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        hasMore && '[mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)]',
      )}
    >
      <div ref={contentRef}>{children}</div>
    </div>
  );
}
