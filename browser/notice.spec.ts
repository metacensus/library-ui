import { expect, test } from '@playwright/test'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  release,
  stops,
} from './rules/motion'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h('main', null, h(ui.Notice, { tone: 'info', title: 'Saved' }, 'Body')),
    )
  })
})

test('it pads its sides twice its top and bottom', async ({ page }) => {
  expect(
    await page
      .locator('.mc-notice')
      .evaluate((el) => getComputedStyle(el).padding),
  ).toBe('12px 24px')
})

test('a dismissed Notice leaves by a fade alone, under each stop too, and by a key at once, and onDismiss runs once it has gone', async ({
  page,
}) => {
  const show = () =>
    page.evaluate(() => {
      const { ui, h, mount } = window.harness
      window.calls = []
      return mount(
        h(
          'main',
          null,
          h(
            ui.Notice,
            {
              key: Math.random(),
              tone: 'caution',
              title: 'Saved offline',
              onDismiss: () => window.calls.push(['dismiss']),
            },
            'Body',
          ),
        ),
      )
    })
  const notice = page.locator('.mc-notice')
  const dismiss = page.getByRole('button', { name: 'Dismiss' })
  const leaves = async () => {
    await show()
    await hold(page)
    await dismiss.click()
    // The press's own spring back is no part of the exit.
    await dismiss.evaluate((el) =>
      el.getAnimations().forEach((animation) => animation.finish()),
    )
    await expectFadeOnly(notice)
    await release(page)
    await expect
      .poll(() => page.evaluate(() => window.calls))
      .toEqual([['dismiss']])
  }
  await leaves()
  await stops(page, leaves)
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await show()
  await dismiss.focus()
  await page.keyboard.press('Enter')
  await expectInstant(notice)
  await expect
    .poll(() => page.evaluate(() => window.calls))
    .toEqual([['dismiss']])
})
