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
      [400, 500, 700].map((weight) =>
        document.fonts.load(`${weight} 1em Inter`),
      ),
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

test('the hidden copies move no label: its anchor and text sit as they do without the regular copy', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const links = ['Why', 'Research'].map((label, i) => ({
      href: `#${label}`,
      label,
      current: i === 0,
    }))
    return mount(
      h(
        'main',
        null,
        h(ui.Nav, { links }),
        h(ui.Tabs, { label: 'Views', links }),
        h(ui.SegmentedControl, {
          label: 'Span',
          name: 'span',
          defaultValue: 'week',
          options: [
            { value: 'day', label: 'Day' },
            { value: 'week', label: 'Week' },
          ],
        }),
      ),
    )
  })
  const metrics = () =>
    page.evaluate(async () => {
      await document.fonts.ready
      return [
        ...document.querySelectorAll<HTMLElement>(
          '.mc-nav-links a, .mc-tab-links a, .mc-segment',
        ),
      ].map((box) => {
        const text = document.createRange()
        text.selectNodeContents(box.querySelector('.mc-steady')!.firstChild!)
        return [
          box.getBoundingClientRect().height,
          text.getBoundingClientRect().top,
        ]
      })
    })
  await metrics() // a face loads when text first uses it
  const withCopy = await metrics()
  expect(withCopy.length).toBeGreaterThan(4)
  await page.addStyleTag({ content: '.mc-steady::before { content: none; }' })
  expect(withCopy).toEqual(await metrics())
})

test('a bar too narrow for its links shrinks them as it did before the regular copy', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const links = Array.from({ length: 8 }, (_, i) => ({
      href: `#${i}`,
      label: `Page number ${i + 1}`,
      current: i === 5,
    }))
    return mount(
      h(
        'main',
        { style: { width: '300px' } },
        h(ui.Tabs, { label: 'Views', links }),
      ),
    )
  })
  const bar = () =>
    page.evaluate(async () => {
      await document.fonts.ready
      const nav = document.querySelector('.mc-tab-links')!
      return [
        nav.scrollWidth,
        ...[...nav.querySelectorAll('a')].map(
          (a) => a.getBoundingClientRect().width,
        ),
      ]
    })
  await bar() // a face loads when text first uses it
  const withCopy = await bar()
  await page.addStyleTag({
    content: `.mc-steady::before { content: none; }
      .mc-steady::after { min-inline-size: auto; overflow: hidden; }`,
  })
  expect(withCopy).toEqual(await bar())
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
