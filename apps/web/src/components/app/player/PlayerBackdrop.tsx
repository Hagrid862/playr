import { AnimatePresence, motion } from 'framer-motion';

/**
 * The current cover, blurred, behind the full player. The layer above the image
 * pulls it back towards the theme background so text keeps its contrast.
 */
export function PlayerBackdrop({
  coverUrl,
  reducedMotion,
}: {
  coverUrl: string | null | undefined;
  reducedMotion: boolean;
}) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <AnimatePresence initial={false}>
        {coverUrl && (
          <motion.div
            key={coverUrl}
            data-testid="player-backdrop"
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.6 }}
          >
            <img src={coverUrl} alt="" className="size-full scale-125 object-cover blur-3xl" />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="absolute inset-0 bg-background/75" />
    </div>
  );
}
