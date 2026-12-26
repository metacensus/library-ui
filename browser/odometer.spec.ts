import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Odometer } from '@metacensus/library-ui'
import { expectFadeOnly, expectInstant, slow, stops } from './rules/motion'

/** Renders an Odometer at `value`, and with `hold` holds every animation
 *  where it starts. */
const show = (
  page: Page,
  value: number,
  hold = false,
  format?: Intl.NumberFormatOptions,
) =>
  page.evaluate(
    async ({ value, hold, format }) => {
      const { ui, h, mount } = window.harness
      await mount(
        h(
          'main',
          null,
          h('h1', null, 'Odometer'),
          h(ui.Odometer, { value, format }),
        ),
      )
      if (hold) document.getAnimations().forEach((a) => a.pause())
    },
    { value, hold, format },
  )

const odometer = (page: Page) => page.locator('.mc-odometer')

/** Each cell, left to right: its character, then how it changes, `-` where
 *  it does not. */
const cells = (page: Page) =>
  odometer(page).evaluate((el) =>
    [...el.querySelectorAll('.mc-odometer-row > .mc-swap')].map((cell) => {
      const animations = cell.getAnimations({ subtree: true }) as CSSAnimation[]
      const how = animations
        .map((a) => a.animationName)
        .sort()
        .join('+')
      return `${cell.firstElementChild!.textContent} ${how || '-'}`
    }),
  )

const play = (page: Page) =>
  page.evaluate(() => document.getAnimations().forEach((a) => a.play()))

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test.describe('with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('the server markup shows the number', async ({ page }) => {
    await page.route('/odometer', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Odometer</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(Odometer, { value: 1234 }),
        )}</body></html>`,
      }),
    )
    await page.goto('/odometer')
    await expect(page.locator('.mc-odometer-row')).toHaveText('1,234')
  })
})

test('it is read once, as the formatted number, and drawn in tabular figures', async ({
  page,
}) => {
  await show(page, 1234)
  await expect(odometer(page).locator('.mc-visually-hidden')).toHaveText(
    '1,234',
  )
  await expect(odometer(page).locator('.mc-odometer-row')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  expect(
    await odometer(page).evaluate(
      (el) => getComputedStyle(el).fontVariantNumeric,
    ),
  ).toBe('tabular-nums')
  expect(await cells(page)).toEqual(['1 -', ', -', '2 -', '3 -', '4 -'])
})

test('a rise rolls each changed digit up, and only those', async ({ page }) => {
  await show(page, 1234)
  await show(page, 1244, true)
  expect(await cells(page)).toEqual([
    '1 -',
    ', -',
    '2 -',
    '4 mc-swap-roll-in+mc-swap-roll-out',
    '4 -',
  ])
  await expect(odometer(page).locator('.mc-swap-up')).toHaveCount(4)
})

test('999 to 1,000 rolls the nines up and fades in the separator and the new place; back down rolls them down', async ({
  page,
}) => {
  await show(page, 999)
  await show(page, 1000, true)
  expect(await cells(page)).toEqual([
    '1 mc-appear',
    ', mc-appear',
    '0 mc-swap-roll-in+mc-swap-roll-out',
    '0 mc-swap-roll-in+mc-swap-roll-out',
    '0 mc-swap-roll-in+mc-swap-roll-out',
  ])
  await expect(odometer(page).locator('.mc-visually-hidden')).toHaveText(
    '1,000',
  )
  await play(page)
  await show(page, 999, true)
  expect(await cells(page)).toEqual(
    Array(3).fill('9 mc-swap-roll-in+mc-swap-roll-out'),
  )
  await expect(odometer(page).locator('.mc-swap-down')).toHaveCount(3)
})

test('a percentage rolls its digits and keeps its sign', async ({ page }) => {
  const percent = { style: 'percent' } as const
  await show(page, 0.42, false, percent)
  await show(page, 0.43, true, percent)
  expect(await cells(page)).toEqual([
    '4 -',
    '3 mc-swap-roll-in+mc-swap-roll-out',
    '% -',
  ])
})

test('under both stops the digits only fade', async ({ page }) => {
  await stops(page, async () => {
    await show(page, 999)
    const undo = await slow(page, ':root')
    await show(page, 1000, true)
    await expectFadeOnly(odometer(page))
    await undo()
    await play(page)
  })
})

test('after a key press a change lands at once', async ({ page }) => {
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.keyboard.press('ArrowUp')
  await show(page, 999)
  await show(page, 1000, true)
  await expectInstant(odometer(page).locator('.mc-swap, .mc-swap > *'))
})
