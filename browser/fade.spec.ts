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

  test('fails within its bound, naming the animation left', async ({
    page,
  }) => {
    await animate(page, 'shown', 60_000)
    await expect(faded(page)).rejects.toThrow('shown-fade on <p>')
  })
})
