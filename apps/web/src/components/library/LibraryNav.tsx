import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  BooksIcon,
  DiscIcon,
  ListBulletsIcon,
  MicrophoneStageIcon,
  MusicNotesIcon,
} from '@phosphor-icons/react';
import { Link, useLocation } from '@tanstack/react-router';

interface NavItem {
  to: string;
  icon: React.ReactNode;
  label: string;
  matchPath: string;
}

const navItems: NavItem[] = [
  {
    to: '/app/library/overview',
    icon: <BooksIcon className="size-4" />,
    label: 'Overview',
    matchPath: '/app/library/overview',
  },
  {
    to: '/app/library/artists',
    icon: <MicrophoneStageIcon className="size-4" />,
    label: 'Artists',
    matchPath: '/app/library/artists',
  },
  {
    to: '/app/library/albums',
    icon: <DiscIcon className="size-4" />,
    label: 'Albums',
    matchPath: '/app/library/albums',
  },
  {
    to: '/app/library/songs',
    icon: <ListBulletsIcon className="size-4" />,
    label: 'Songs',
    matchPath: '/app/library/songs',
  },
  {
    to: '/app/library/genres',
    icon: <MusicNotesIcon className="size-4" />,
    label: 'Genres',
    matchPath: '/app/library/genres',
  },
];

export function LibraryNav({ className }: { className?: string }) {
  const location = useLocation();

  const isActive = (matchPath: string) => {
    return location.pathname.startsWith(matchPath);
  };

  return (
    <nav
      aria-label="Library sections"
      data-testid="library-nav"
      className={cn('flex shrink-0 items-center gap-1 px-4 py-2', className)}
    >
      {navItems.map((item) => (
        <Button
          key={item.to}
          variant={isActive(item.matchPath) ? 'secondary' : 'ghost'}
          size="sm"
          className={cn(
            // Five labelled tabs fit a 320px phone only with the icon above the label.
            'h-auto min-h-11 min-w-0 flex-1 flex-col rounded-lg px-0.5 py-1 text-xs transition-colors',
            'sm:flex-none sm:flex-row sm:px-2.5 sm:text-[0.8rem] sm:pointer-fine:h-7 sm:pointer-fine:min-h-0',
            isActive(item.matchPath)
              ? 'text-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
          asChild
        >
          <Link to={item.to} aria-current={isActive(item.matchPath) ? 'page' : undefined}>
            {item.icon}
            <span>{item.label}</span>
          </Link>
        </Button>
      ))}
    </nav>
  );
}
