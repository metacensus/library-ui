export const REDUCE = '(prefers-reduced-motion: reduce)'

export const readStill = () =>
  document.documentElement.classList.contains('still')

/** Whether motion is stopped now, by `:root.still` or by the OS, as the CSS
 *  that honours both reads it; for a script about to move something. */
export const stillNow = () => readStill() || matchMedia(REDUCE).matches
