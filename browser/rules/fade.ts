import { expect, type Page } from '@playwright/test'

/** How long `faded` waits before it fails, well under a test's timeout. */
const bound = 5_000

/** Each finite animation on a rendered element that is running or pending,
 *  described. It runs in the page. */
const unsettled = () =>
  document
    .getAnimations()
    .filter((a) => {
      if (a.timeline !== document.timeline) return false
      if (a.effect?.getComputedTiming().iterations === Infinity) return false
      if (a.playState !== 'running' && !a.pending) return false
      const target = (a.effect as KeyframeEffect | null)?.target
      return Boolean(target?.isConnected && target.checkVisibility())
    })
    .map((a) => {
      const target = (a.effect as KeyframeEffect).target as Element
      const name = 'animationName' in a ? String(a.animationName) : a.id
      return `${name || 'an animation'} on <${target.localName}>, ${a.pending ? 'pending' : a.playState}`
    })

/** Resolves once no finite animation on a rendered element is running or
 *  pending, so axe reads a dialog at full opacity: a fade in flight lowers
 *  every colour's contrast, and a Drawer's is pending for its first frame.
 *  An animation on an element that is not rendered is skipped, since it
 *  cannot lower what axe reads, and so is one a scroll drives, as a dialog
 *  footer's hairline is, which never ends and is no fade. It polls, since
 *  one can start after any read, and fails after `bound`, naming the
 *  animations left. */
export const faded = (page: Page) =>
  expect
    .poll(() => page.evaluate(unsettled), {
      message: `animations unsettled after ${bound}ms`,
      timeout: bound,
      intervals: [20],
    })
    .toEqual([])
