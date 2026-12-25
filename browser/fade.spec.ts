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
    expect(
      await page.evaluate(() =>
        document.getAnimations().map((a) => a.playState),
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
    // With no timeline, a pause task never completes: the animation reads
    // `paused` and pending for as long as the page lives, so only the pending
    // branch of `faded` can see it.
    const read = await page.evaluate(() => {
      const a = new Animation(
        new KeyframeEffect(
          document.getElementById('shown'),
          { opacity: [0, 1] },
          { duration: 60_000 },
        ),
        null,
      )
      a.id = 'shown-fade'
      a.pause()
      return { playState: a.playState, pending: a.pending }
    })
    expect(read).toEqual({ playState: 'paused', pending: true })
    await expect(faded(page)).rejects.toThrow('shown-fade on <p>, pending')
  })

  test('fails within its bound, naming the animation left', async ({
    page,
  }) => {
    await animate(page, 'shown', 60_000)
    await expect(faded(page)).rejects.toThrow('shown-fade on <p>')
  })
})
