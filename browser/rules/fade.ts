import type { Page } from '@playwright/test'

/** Resolves once no finite animation is running, so axe reads a dialog at
 *  full opacity: a fade in flight lowers every colour's contrast. Two frames
 *  pass first, so an animation still pending, as a Drawer's fade is for a
 *  frame after it is visible, is running when it is read; it then polls, since
 *  one can start after any read. */
export const faded = async (page: Page) => {
  await page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  )
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.effect?.getComputedTiming().iterations === Infinity ||
          a.playState !== 'running',
      ),
  )
}
