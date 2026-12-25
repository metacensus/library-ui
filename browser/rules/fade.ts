import type { Page } from '@playwright/test'

/** How long `faded` waits before it names the animations that have not
 *  settled, well under a test's timeout. */
const bound = 5_000

/** The finite animations on rendered elements that are running or pending,
 *  described, or with `settled`, whether there are none. It runs in the page. */
const unsettled = (settled: boolean) => {
  const left = document.getAnimations().filter((a) => {
    if (a.effect?.getComputedTiming().iterations === Infinity) return false
    if (a.playState !== 'running' && !a.pending) return false
    const target = (a.effect as KeyframeEffect | null)?.target
    return Boolean(target?.isConnected && target.checkVisibility())
  })
  if (settled) return left.length === 0
  return left.map((a) => {
    const target = (a.effect as KeyframeEffect).target as Element
    const name = 'animationName' in a ? String(a.animationName) : a.id
    return `${name || 'an animation'} on <${target.localName}>, ${a.pending ? 'pending' : a.playState}`
  })
}

/** Resolves once no finite animation on a rendered element is running or
 *  pending, so axe reads a dialog at full opacity: a fade in flight lowers
 *  every colour's contrast, and a Drawer's is pending for its first frame.
 *  An animation on an element that is not rendered is skipped, since one can
 *  stay pending there. It polls on a timer rather than on frames, since one
 *  can start after any read, and throws after `bound`, naming what is left. */
export const faded = async (page: Page) => {
  try {
    await page.waitForFunction(unsettled, true, {
      polling: 20,
      timeout: bound,
    })
  } catch (error) {
    const left = await page.evaluate(unsettled, false)
    throw new Error(`animations unsettled after ${bound}ms: ${String(left)}`, {
      cause: error,
    })
  }
}
