import { useEffect, useRef, useState } from 'react'

/** `--mc-delay-wait` in ms, as the root's style sets it, read as a time in
 *  `ms` or `s`: 0 where no token sheet sets it, the delay the CSS then has,
 *  and 0 for a `calc()` or `var()` there too. */
export function delayWait(): number {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue('--mc-delay-wait')
    .trim()
  const ms = parseFloat(value) * (/\ds$/.test(value) ? 1000 : 1)
  return Number.isFinite(ms) ? ms : 0
}

/** How long a shown wait holds at least, so it never blinks. */
export const HOLD_WAIT = 500

/** Whether a wait is shown: `busy` once it has lasted `delay` ms, by default
 *  `--mc-delay-wait`, then held for at least `min` ms from when it is drawn,
 *  so a quick wait never shows and a shown one never blinks. It is `false` on
 *  the server and the first render, and it gates only what is drawn: announce
 *  a wait from `busy` itself. */
export function useShownBusy(
  busy: boolean,
  { delay, min = HOLD_WAIT }: { delay?: number; min?: number } = {},
): boolean {
  const [shown, setShown] = useState(false)
  // When the shown wait was committed, read after the commit that draws it,
  // so a slow render never shortens the hold.
  const drawn = useRef(0)
  useEffect(() => {
    if (shown) drawn.current = performance.now()
  }, [shown])
  useEffect(() => {
    if (busy === shown) return
    const wait = busy
      ? (delay ?? delayWait())
      : Math.max(0, drawn.current + min - performance.now())
    const timer = setTimeout(() => setShown(busy), wait)
    return () => clearTimeout(timer)
  }, [busy, shown, delay, min])
  return shown
}
