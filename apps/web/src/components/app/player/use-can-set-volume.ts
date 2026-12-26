import { useEffect, useState } from 'react';

const PROBE_VOLUME = 0.5;
/** WebKit can take the value and put the old one back in a queued task. */
const PROBE_RECHECK_MS = 100;

/**
 * False where the page cannot change the volume because it belongs to the hardware
 * buttons (iOS and iPadOS). Detected by writing to a detached audio element.
 */
export function useCanSetVolume() {
  const [canSetVolume, setCanSetVolume] = useState(true);

  useEffect(() => {
    const probe = document.createElement('audio');
    probe.volume = PROBE_VOLUME;
    const check = () => setCanSetVolume(probe.volume === PROBE_VOLUME);
    check();
    const timer = setTimeout(check, PROBE_RECHECK_MS);
    return () => clearTimeout(timer);
  }, []);

  return canSetVolume;
}
