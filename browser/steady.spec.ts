import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SteadyText } from '../packages/library-ui/src/ground/SteadyText.js'
import { expectSteadyWidth } from './rules/steady.js'

const labels = ['Week', 'Mmmm wide label', 'iii']

/** Each label as a server renders it, a SteadyText in a button, and beside it
 *  a bare span for the contrast. */
const mount = (page: Page) =>
  page.evaluate(
    ({ steady, labels }) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Steady</h1>${steady}` +
        labels.map((l) => `<p><span class="bare">${l}</span></p>`).join('') +
        `</main>`
    },
    {
      labels,
      steady: labels
        .map((l) =>
          renderToStaticMarkup(
            createElement('button', null, createElement(SteadyText, null, l)),
          ),
        )
        .join(''),
    },
  )

const weigh = (page: Page, selector: string, bold: boolean) =>
  page.evaluate(
    ([selector, bold]) =>
      document
        .querySelectorAll<HTMLElement>(selector as string)
        .forEach((el) => (el.style.fontWeight = bold ? '700' : '400')),
    [selector, bold] as const,
  )

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.addStyleTag({ url: '/steady.css' })
  await mount(page)
  // Loaded before any measure, for each weight the specs turn between.
  await page.evaluate(() =>
    Promise.all(
      [400, 700].map((weight) => document.fonts.load(`${weight} 1em Inter`)),
    ),
  )
})

test('bold or regular, a SteadyText measures the same width', async ({
  page,
}) => {
  const steady = page.locator('.mc-steady')
  await weigh(page, '.mc-steady', false)
  await expectSteadyWidth(steady, () => weigh(page, '.mc-steady', true))
  await expectSteadyWidth(steady, () => weigh(page, '.mc-steady', false))
})

test('a label whose regular text is wider than its bold keeps one width', async ({
  page,
}) => {
  // Letter-spacing at 400 only, and in the regular copy, makes the regular
  // text the wider, as whole-pixel advances can in Linux Chromium.
  await page.addStyleTag({
    content: `.mc-steady[style*='400'], .mc-steady::before { letter-spacing: 2px; }
      .mc-steady::after { letter-spacing: 0; }`,
  })
  const steady = page.locator('.mc-steady')
  await weigh(page, '.mc-steady', false)
  await expectSteadyWidth(steady, () => weigh(page, '.mc-steady', true))
  await expectSteadyWidth(steady, () => weigh(page, '.mc-steady', false))
})

test('the helper fails a bare label, which changes width when it turns bold', async ({
  page,
}) => {
  const bare = page.locator('.bare')
  await weigh(page, '.bare', false)
  await expect(
    expectSteadyWidth(bare, () => weigh(page, '.bare', true)),
  ).rejects.toThrow()
})

test('its string reaches the accessibility tree once, and a selection copies it once', async ({
  page,
}) => {
  for (const label of labels)
    await expect(
      page.getByRole('button', { name: label, exact: true }),
    ).toHaveCount(1)
  const copied = await page.evaluate(() => {
    const range = document.createRange()
    range.selectNodeContents(document.querySelector('button')!)
    const selection = getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
    return selection.toString()
  })
  expect(copied.trim()).toBe('Week')
  const copy = await page
    .locator('.mc-steady')
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el, '::after')
      return [style.userSelect, style.visibility, style.height]
    })
  expect(copy).toEqual(['none', 'hidden', '0px'])
  const before = await page
    .locator('.mc-steady')
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el, '::before')
      return [style.userSelect, style.visibility, style.height]
    })
  expect(before).toEqual(['none', 'hidden', '0px'])
})
