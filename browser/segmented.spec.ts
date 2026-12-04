import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement, type ComponentProps } from 'react'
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
 *  `window.calls`. Resolves once React commits it: `mount` only schedules
 *  the render, and WebKit can run the next evaluate first. */
const mount = (page: Page, props: object = { defaultValue: 'week' }) =>
  page.evaluate(
    ({ span, props }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      let committed!: () => void
      const rendered = new Promise<void>((resolve) => (committed = resolve))
      mount(
        h(
          'main',
          { ref: () => committed() },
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
      return rendered
    },
    { span, props },
  )

/** Span rendered on the server and left unhydrated, in a form between two
 *  stops. */
const unhydrated = (page: Page) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Span</h1><a href="#">Before</a><form>${html}</form><a href="#">After</a></main>`
    },
    renderToString(
      createElement(SegmentedControl, { ...span, defaultValue: 'week' }),
    ),
  )

const submitted = (page: Page) =>
  page.evaluate(() => [...new FormData(document.querySelector('form')!)])

const radio = (page: Page, name: string) => page.getByRole('radio', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the group is named and announces its checked option', async ({
  page,
}) => {
  await mount(page)
  const group = page.getByRole('group', { name: 'Span' })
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

test('arrow keys move the selection, and Tab enters and leaves on the checked option', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await radio(page, 'Week').focus()
  for (const [key, name] of [
    ['ArrowRight', 'Month'],
    ['ArrowLeft', 'Week'],
    ['ArrowUp', 'Day'],
    ['ArrowDown', 'Week'],
  ] as const) {
    await page.keyboard.press(key)
    await expect(radio(page, name), key).toBeChecked()
    await expect(radio(page, name), key).toBeFocused()
  }
  expect(await calls(page)).toEqual([['month'], ['week'], ['day'], ['week']])
  // WebKit tabs to controls only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(radio(page, 'Week')).toBeFocused()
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

test('before hydration, a click and an arrow key check an option, styled from the radio, and the form submits it', async ({
  page,
  browserName,
}) => {
  await unhydrated(page)
  await expect(page.getByRole('group', { name: 'Span' })).toBeAttached()
  await page.getByText('Day').click()
  await expect(radio(page, 'Day')).toBeChecked()
  await radio(page, 'Day').focus()
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Week')).toBeChecked()
  expect(await submitted(page)).toEqual([['span', 'week']])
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
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('with value null, nothing is checked and a click reports without checking', async ({
  page,
}) => {
  await mount(page, { value: null })
  await expect(page.locator('input:checked')).toHaveCount(0)
  await page.getByText('Month').click()
  expect(await calls(page)).toEqual([['month']])
  await expect(page.locator('input:checked')).toHaveCount(0)
  await mount(page, { value: 'month' })
  await expect(radio(page, 'Month')).toBeChecked()
})

test('with value undefined, a click checks the option', async ({ page }) => {
  await page.evaluate((span) => {
    const { ui, h, mount } = window.harness
    mount(h(ui.SegmentedControl, { ...span, value: undefined }))
  }, span)
  await page.getByText('Month').click()
  await expect(radio(page, 'Month')).toBeChecked()
})

test('arrows skip a disabled option, and a disabled group checks nothing', async ({
  page,
}) => {
  await mount(page, {
    defaultValue: 'day',
    options: [
      { value: 'day', label: 'Day' },
      { value: 'week', label: 'Week', disabled: true },
      { value: 'month', label: 'Month' },
    ],
  })
  await radio(page, 'Day').focus()
  await page.keyboard.press('ArrowRight')
  await expect(radio(page, 'Month')).toBeChecked()
  expect(await calls(page)).toEqual([['month']])
  await mount(page, { defaultValue: 'day', disabled: true })
  await page.getByText('Week').click({ force: true })
  await expect(radio(page, 'Week')).toBeDisabled()
  await expect(radio(page, 'Week')).not.toBeChecked()
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!.closest('.mc-segment')!)
    return [s.outlineStyle, s.outlineWidth]
  })

for (const hydrated of [true, false]) {
  test(`${hydrated ? 'hydrated' : 'before hydration'}, the focus ring shows`, async ({
    page,
  }) => {
    await (hydrated ? mount(page) : unhydrated(page))
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.locator('input:not(:checked)').first().focus()
      expect(await ring(page), scheme).toEqual(['solid', '2px'])
      await page.keyboard.press('ArrowRight')
      expect(await ring(page), scheme).toEqual(['solid', '2px'])
    }
  })
}

test('axe passes with none, one and a disabled option chosen, and in an invalid Field, in light and dark', async ({
  page,
}) => {
  for (const [state, props] of [
    ['none chosen', { value: null }],
    ['one chosen', { defaultValue: 'week' }],
    [
      'one disabled',
      {
        options: [
          { value: 'day', label: 'Day' },
          { value: 'week', label: 'Week', disabled: true },
        ],
      },
    ],
    ['the group disabled', { disabled: true }],
  ] as const) {
    await mount(page, props)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        `${state}, ${scheme}`,
      ).toEqual([])
    }
  }
  await page.evaluate((span) => {
    const { ui, h, mount } = window.harness
    mount(
      h(
        'main',
        null,
        h('h1', null, 'Span'),
        h(ui.Field, {
          error: 'Pick a span',
          children: h(ui.SegmentedControl, span),
        }),
      ),
    )
  }, span)
  await expect(
    page.getByRole('group', { name: 'Span' }),
  ).toHaveAccessibleDescription('Pick a span')
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      `invalid, ${scheme}`,
    ).toEqual([])
  }
})

test('the label sits 0.375rem above the row, its text at the row’s start', async ({
  page,
}) => {
  await mount(page)
  const { gap, indent } = await page.evaluate(() => {
    const legend = document.querySelector('legend')!
    const row = document.querySelector('.mc-segments')!.getBoundingClientRect()
    const text = document.createRange()
    text.selectNodeContents(legend)
    const label = text.getBoundingClientRect()
    return {
      gap: row.top - legend.getBoundingClientRect().bottom,
      indent: label.left - row.left,
    }
  })
  expect(gap).toBeCloseTo(6, 1)
  expect(indent).toBeCloseTo(0, 1)
})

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

// Checked by `make typecheck`: an option's label is a string.
export const typeChecks: ComponentProps<typeof SegmentedControl>[] = [
  {
    label: 'Span',
    options: [
      {
        value: 'day',
        // @ts-expect-error a label that is not a string.
        label: createElement('em', null, 'Day'),
      },
    ],
  },
]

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
