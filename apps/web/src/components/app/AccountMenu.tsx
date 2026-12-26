import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Spinner } from '@/components/ui/spinner';
import { useSignOut } from '@/hooks/useSignOut';
import { useAuthStore } from '@/stores/auth.store';
import { SignOutIcon, UserCircleIcon } from '@phosphor-icons/react';

/** Who is signed in, and the way out, for screens without the sidebar. */
export function AccountMenu() {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { signOut, isSigningOut } = useSignOut();

  if (!isAuthenticated || !user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-foreground/40 hover:text-foreground"
          aria-label="Account"
          disabled={isSigningOut}
        >
          {isSigningOut ? (
            <Spinner />
          ) : (
            <UserCircleIcon className="size-5" weight="bold" aria-hidden />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <span className="block truncate text-sm text-foreground">
            {user.firstName} {user.lastName}
          </span>
          <span className="block truncate">@{user.username}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="gap-2 pointer-coarse:min-h-11" onSelect={() => void signOut()}>
          <SignOutIcon />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
