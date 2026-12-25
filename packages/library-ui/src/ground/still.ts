export const REDUCE = '(prefers-reduced-motion: reduce)'
export const MOTION_KEY = 'mc-motion'

// Where storage is blocked, a choice lasts the page here.
const kept = new Map<string, string>()

/** The value stored at `key`, or the page's own where storage is blocked. */
export function stored(key: string): string | null {
  try {
    return localStorage.getItem(key)
    // eslint-disable-next-line no-restricted-syntax -- blocked storage: the page's own value stands in
  } catch {
    return kept.get(key) ?? null
  }
}

/** Stores `value` at `key`, or removes it for `null`. */
export function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    // eslint-disable-next-line no-restricted-syntax -- blocked storage: the page keeps the value
  } catch {
    if (value === null) kept.delete(key)
    else kept.set(key, value)
  }
}

export const readStill = () =>
  document.documentElement.classList.contains('still')

/** Whether motion is stopped now, as `displayScript` decides it: by
 *  `:root.still`, else by the OS unless the viewer chose full motion; for a
 *  script about to move something. */
export const stillNow = () =>
  readStill() || (stored(MOTION_KEY) !== 'full' && matchMedia(REDUCE).matches)
