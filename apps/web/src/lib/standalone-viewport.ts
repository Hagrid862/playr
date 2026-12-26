/**
 * An installed iPhone app reports no safe area unless the page asks to cover the screen, and
 * the bottom navigation then sits under the home indicator. Only upright: held sideways the
 * page would run under the camera, and the layouts here do not pad their sides.
 */
export function coverScreenWhenInstalledUpright(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta || !window.matchMedia('(display-mode: standalone)').matches) return;

  const base = meta.content;
  const portrait = window.matchMedia('(orientation: portrait)');
  const apply = () => {
    meta.content = portrait.matches ? `${base}, viewport-fit=cover` : base;
  };
  apply();
  portrait.addEventListener('change', apply);
}
