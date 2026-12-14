export const REDUCE = '(prefers-reduced-motion: reduce)'
export const MOTION_KEY = 'mc-motion'

/** The value stored at `key`, or none where storage is blocked. */
export function stored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Stores `value` at `key`, or removes it for `null`. */
export function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Blocked storage: the choice lasts the page.
  }
}

export const readStill = () =>
  document.documentElement.classList.contains('still')

/** Whether motion is stopped now, as `displayScript` decides it: by
 *  `:root.still`, else by the OS unless the viewer chose full motion; for a
 *  script about to move something. */
export const stillNow = () =>
  readStill() || (stored(MOTION_KEY) !== 'full' && matchMedia(REDUCE).matches)
