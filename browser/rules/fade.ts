import type { Page } from '@playwright/test'

/** Resolves once every finite animation has ended, so axe reads a dialog at
 *  full opacity: a fade in flight lowers every colour's contrast. */
export const faded = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  )
