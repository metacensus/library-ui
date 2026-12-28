import { expect, test, type Page } from '@playwright/test'
import { faded } from './rules/fade'

const animate = (page: Page, id: string, duration: number) =>
  page.evaluate(
    ([id, duration]) => {
      document
        .getElementById(id)!
        .animate({ opacity: [0, 1] }, { duration, id: `${id}-fade` })
    },
    [id, duration] as const,
  )

test.describe('faded', () => {
  test.beforeEach(({ page }) =>
    page.setContent(
      '<p id="shown">Shown</p><p id="hidden" style="display: none">Hidden</p>',
    ),
  )

  test('waits out a finite animation on a rendered element, pending or running', async ({
    page,
  }) => {
    await animate(page, 'shown', 300)
    await faded(page)
    // WebKit can list one just finished for a frame.
    expect(
      await page.evaluate(() =>
        document
          .getAnimations()
          .map((a) => a.playState)
          .filter((state) => state !== 'finished'),
      ),
    ).toEqual([])
  })

  test('skips an animation on an element that is not rendered', async ({
    page,
  }) => {
    await animate(page, 'hidden', 60_000)
    await faded(page)
  })

  test('names an animation that is pending and not running', async ({
    page,
  }) => {
    // A pause stays pending until the next frame, so it reads `paused` and
    // pending only in the task that makes it. Each read of `faded` is run in
    // such a task: a fresh paused animation, then the page's own read, then
    // its cancel. Only the pending branch of `faded` can see it.
    const inTask = {
      evaluate: (read: () => string[]) =>
        page.evaluate((source) => {
          const a = document
            .getElementById('shown')!
            .animate(
              { opacity: [0, 1] },
              { duration: 60_000, id: 'shown-fade' },
            )
          a.pause()
          const state = [a.playState, a.pending]
          const seen = (0, eval)(`(${source})`)() as string[]
          a.cancel()
          return state.join() === 'paused,true' ? seen : ['not pending-only']
        }, read.toString()),
    } as unknown as Page
    await expect(faded(inTask, 200)).rejects.toThrow(
      'shown-fade on <p>, pending',
    )
  })

  test('fails within its bound, naming the animation left', async ({
    page,
  }) => {
    await animate(page, 'shown', 60_000)
    await expect(faded(page, 200)).rejects.toThrow('shown-fade on <p>')
  })
})
