import type { Page } from '@playwright/test'

/** Resolves once no finite, time-driven animation is running, so axe reads a
 *  dialog at full opacity: a fade in flight lowers every colour's contrast.
 *  One a scroll drives, as a dialog footer's hairline is, never ends, and
 *  is no fade. It polls rather than reading the animations once, since one
 *  can start after the read, as an edge dialog's does a frame after it is
 *  visible. */
export const faded = (page: Page) =>
  page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.timeline !== document.timeline ||
          a.effect?.getComputedTiming().iterations === Infinity ||
          a.playState !== 'running',
      ),
  )
