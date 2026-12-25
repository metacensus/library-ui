import type { Page } from '@playwright/test'

/** Resolves once no panel is marked entering and no finite animation is
 *  running, so axe reads a dialog at full opacity and a measure its full box: a fade in flight lowers every colour's contrast. It polls
 *  rather than reading the animations once, since one can start after the
 *  read, as a Drawer's does a frame after it is visible. */
export const faded = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.querySelector('[data-entering]') &&
      document
        .getAnimations()
        .every(
          (a) =>
            a.effect?.getComputedTiming().iterations === Infinity ||
            a.playState !== 'running',
        ),
  )
