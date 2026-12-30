import { useEffect, useState } from 'react'

/** Whether a wait is shown: `busy` once it has lasted `delay` ms, then held
 *  for at least `min` ms, so a quick wait never shows and a shown one never
 *  blinks. `delay` matches `--mc-delay-wait`. It is `false` on the server and
 *  the first render, and it gates only what is drawn: announce a wait from
 *  `busy` itself. */
export function useShownBusy(
  busy: boolean,
  { delay = 300, min = 500 }: { delay?: number; min?: number } = {},
): boolean {
  const [since, setSince] = useState<number | null>(null)
  const shown = since !== null
  useEffect(() => {
    if (busy === shown) return
    const wait = busy ? delay : Math.max(0, since! + min - performance.now())
    const timer = setTimeout(
      () => setSince(busy ? performance.now() : null),
      wait,
    )
    return () => clearTimeout(timer)
  }, [busy, shown, since, delay, min])
  return shown
}
