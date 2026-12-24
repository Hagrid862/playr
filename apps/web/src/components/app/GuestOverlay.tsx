import { PlayCircleIcon } from '@phosphor-icons/react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Dialog } from 'radix-ui';

export function GuestOverlay() {
  // A modal dialog keeps keyboard focus and screen readers away from the app behind it. It is
  // always open: the only ways out are the two links.
  // It must stack above the mobile player and bottom navigation (z-40) and the queue sheet; the extra bottom
  // padding lets the links scroll clear of them.
  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Content className="fixed inset-0 z-[100000] flex overflow-y-auto p-4 pb-28 md:p-8 bg-black/40 backdrop-blur-[12px] animate-in fade-in duration-500 outline-none">
          {/* Sized by height as well as width, so both links show without scrolling on small and
              landscape phones. */}
          <div className="m-auto max-w-4xl w-full bg-surface border border-foreground/10 rounded-lg p-6 [@media(min-height:40rem)]:p-8 md:[@media(min-height:50rem)]:p-20 shadow-[0_0_100px_rgba(0,0,0,0.5)] text-center flex flex-col items-center gap-6 [@media(min-height:40rem)]:gap-10 md:[@media(min-height:50rem)]:gap-16 ring-1 ring-foreground/5">
            <div className="flex flex-col items-center gap-4 [@media(min-height:40rem)]:gap-6 md:[@media(min-height:50rem)]:gap-10">
              <div className="flex items-center gap-4 md:gap-6 animate-in slide-in-from-bottom-4 duration-700 delay-150 fill-mode-both">
                <PlayCircleIcon
                  className="fill-primary size-12 [@media(min-height:40rem)]:size-16 md:[@media(min-height:50rem)]:size-24 drop-shadow-[0_0_20px_theme(colors.primary/40%)]"
                  weight="fill"
                />
                <h1 className="text-4xl [@media(min-height:40rem)]:text-5xl md:[@media(min-height:50rem)]:text-8xl font-bold text-primary tracking-tighter">
                  Playr
                </h1>
              </div>

              <div className="flex flex-col gap-3 [@media(min-height:40rem)]:gap-4 animate-in slide-in-from-bottom-4 duration-700 delay-300 fill-mode-both">
                <Dialog.Title asChild>
                  <h2 className="text-2xl [@media(min-height:40rem)]:text-3xl md:[@media(min-height:50rem)]:text-5xl font-bold text-foreground tracking-tight leading-tight text-balance">
                    Your music, your way
                  </h2>
                </Dialog.Title>
                <Dialog.Description className="text-muted-foreground text-base [@media(min-height:40rem)]:text-lg md:[@media(min-height:50rem)]:text-2xl max-w-xl mx-auto leading-relaxed text-pretty">
                  Stream your favorite songs, create playlists, and discover new music in your
                  personal lossless library.
                </Dialog.Description>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 [@media(min-height:40rem)]:gap-4 w-full max-w-md mx-auto items-center justify-center animate-in slide-in-from-bottom-4 duration-700 delay-500 fill-mode-both">
              <Button
                asChild
                size="lg"
                className="w-full max-w-[240px] sm:max-w-none sm:flex-1 text-lg [@media(min-height:40rem)]:text-xl h-12 [@media(min-height:40rem)]:h-15 md:[@media(min-height:50rem)]:h-20 rounded-lg shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all hover:-translate-y-1"
              >
                <Link to="/auth/register">Get Started</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="w-full max-w-[240px] sm:max-w-none sm:flex-1 text-lg [@media(min-height:40rem)]:text-xl h-12 [@media(min-height:40rem)]:h-15 md:[@media(min-height:50rem)]:h-20 rounded-lg bg-muted/30 border-foreground/10 hover:bg-muted/60 transition-all hover:-translate-y-1"
              >
                <Link to="/auth/login">Sign In</Link>
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
