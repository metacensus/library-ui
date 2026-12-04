import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { SegmentedControl } from '@metacensus/library-ui'
import { expectSteadyWidth } from './rules/steady.js'
import { expectSaidInWords } from './rules/words'

const span = {
  label: 'Span',
  name: 'span',
  options: [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
  ],
}

/** Mounts Span with `props`, between two stops, its `onChange` logged to
 *  `window.calls`. */
const mount = (page: Page, props: object = { defaultValue: 'week' }) =>
  page.evaluate(
    ({ span, props }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Span'),
          h('a', { href: '#' }, 'Before'),
          h(ui.SegmentedControl, {
            ...span,
            ...props,
            onChange: (v: string) => calls.push([v]),
          }),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    { span, props },
  )

const unhydrated = (page: Page) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Span</h1>${html}</main>`
    },
    renderToString(
      createElement(SegmentedControl, { ...span, defaultValue: 'week' }),
    ),
  )

const radio = (page: Page, name: string) => page.getByRole('radio', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the group is named and announces its checked option', async ({
  page,
}) => {
  await mount(page)
  const group = page.getByRole('radiogroup', { name: 'Span' })
  await expect(group.getByRole('radio')).toHaveCount(3)
  for (const name of ['Day', 'Week', 'Month'])
    await expect(group.getByRole('radio', { name })).toBeAttached()
  await expect(radio(page, 'Week')).toBeChecked()
})

test('a click selects and reports the value once', async ({ page }) => {
  await mount(page)
  await page.getByText('Month').click()
  await expect(radio(page, 'Month')).toBeChecked()
  expect(await calls(page)).toEqual([['month']])
})

test('arrow keys move the selection and wrap, and Tab enters and leaves on the checked option', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await radio(page, 'Week').focus()
  for (const [key, name] of [
    ['ArrowRight', 'Month'],
    ['ArrowRight', 'Day'],
    ['ArrowLeft', 'Month'],
    ['ArrowDown', 'Day'],
    ['ArrowUp', 'Month'],
  ] as const) {
    await page.keyboard.press(key)
    await expect(radio(page, name), key).toBeChecked()
    await expect(radio(page, name), key).toBeFocused()
  }
  expect(await calls(page)).toEqual([
    ['month'],
    ['day'],
    ['month'],
    ['day'],
    ['month'],
  ])
  // WebKit tabs to controls only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(radio(page, 'Month')).toBeFocused()
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('controlled, it reports a click and checks only the value it is given', async ({
  page,
}) => {
  await mount(page, { value: 'day' })
  await page.getByText('Week').click()
  expect(await calls(page)).toEqual([['week']])
  await expect(radio(page, 'Day')).toBeChecked()
  await mount(page, { value: 'week' })
  await expect(radio(page, 'Week')).toBeChecked()
})

test('before hydration, a click and an arrow key check an option, styled from the radio', async ({
  page,
}) => {
  await unhydrated(page)
  await page.getByText('Day').click()
  await expect(radio(page, 'Day')).toBeChecked()
  await radio(page, 'Day').focus()
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Week')).toBeChecked()
  const backgrounds = await page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'))
    probe.style.background = 'var(--mc-fill-solid)'
    const fill = getComputedStyle(probe).backgroundColor
    probe.remove()
    return Array.from(
      document.querySelectorAll('.mc-segment'),
      (el) => getComputedStyle(el).backgroundColor === fill,
    )
  })
  expect(backgrounds).toEqual([false, true, false])
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!.closest('.mc-segment')!)
    return [s.outlineStyle, s.outlineWidth]
  })

for (const hydrated of [true, false]) {
  test(`${hydrated ? 'hydrated' : 'before hydration'}, the focus ring shows and axe passes in light and dark`, async ({
    page,
  }) => {
    await (hydrated ? mount(page) : unhydrated(page))
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      await page.locator('input:not(:checked)').first().focus()
      expect(await ring(page), scheme).toEqual(['solid', '2px'])
      await page.keyboard.press('ArrowRight')
      expect(await ring(page), scheme).toEqual(['solid', '2px'])
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
  })
}

test('choosing a segment changes no element width', async ({ page }) => {
  await mount(page)
  const everything = page.locator('.mc-segments, .mc-segment, .mc-steady')
  await expectSteadyWidth(everything, () => page.getByText('Month').click())
  await expectSteadyWidth(everything, () => page.getByText('Day').click())
})

const weights = (page: Page) =>
  page
    .locator('.mc-segment .mc-steady')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight))

test('the chosen segment is bold and the others are regular', async ({
  page,
}) => {
  await mount(page)
  expect(await weights(page)).toEqual(['500', '700', '500'])
  await page.getByText('Month').click()
  expect(await weights(page)).toEqual(['500', '500', '700'])
})

test('a segment whose label is not a string stays regular when chosen', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    mount(
      h(ui.SegmentedControl, {
        label: 'Span',
        name: 'span',
        defaultValue: 'day',
        options: [
          { value: 'day', label: h('em', null, 'Day') },
          { value: 'week', label: h('em', null, 'Week') },
        ],
      }),
    )
  })
  const segment = page.locator('.mc-segment').nth(1)
  await expectSteadyWidth(page.locator('.mc-segment'), () => segment.click())
  await expect(radio(page, 'Week')).toBeChecked()
  await expect(segment).toHaveCSS('font-weight', '500')
})

test('the chosen option says it is checked in words, and the others do not', async ({
  page,
}) => {
  await mount(page)
  await expectSaidInWords(radio(page, 'Week'), ['Week', 'checked'])
  await expect(
    expectSaidInWords(radio(page, 'Day'), 'checked'),
  ).rejects.toThrow(/said in words/)
  await page.getByText('Month').click()
  await expectSaidInWords(radio(page, 'Month'), 'checked')
})
