import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectSteadyWidth, withRealBold } from './rules/steady.js'
import { expectSaidInWords } from './rules/words'

const only = {
  label: 'Only show',
  name: 'only',
  options: [
    { value: 'mine', label: 'Mine' },
    { value: 'flagged', label: 'Flagged' },
    { value: 'late', label: 'Late' },
  ],
}

/** Mounts Only show with `props`, in a form between two stops, its `onChange`
 *  logged to `window.calls`, and resolves once React commits it. */
const mount = (page: Page, props: object = {}) =>
  page.evaluate(
    ({ only, props }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Only show'),
          h('a', { href: '#' }, 'Before'),
          h(
            'form',
            null,
            h(ui.ToggleGroup, {
              ...only,
              ...props,
              onChange: (v: string[]) => calls.push([v]),
            }),
          ),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    { only, props },
  )

const pill = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const calls = (page: Page) => page.evaluate(() => window.calls)
const submitted = (page: Page) =>
  page.evaluate(() => [...new FormData(document.querySelector('form')!)])

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the group is named, and each option is a pressed or unpressed button', async ({
  page,
}) => {
  await mount(page, { defaultValue: ['flagged'] })
  const group = page.getByRole('group', { name: 'Only show' })
  await expect(group.getByRole('button')).toHaveCount(3)
  await expect(pill(page, 'Mine')).toHaveAttribute('aria-pressed', 'false')
  await expect(pill(page, 'Flagged')).toHaveAttribute('aria-pressed', 'true')
  await expect(pill(page, 'Flagged').locator('svg')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
})

test('each option is a Tab stop, and Space and Enter toggle it, reporting the pressed values in the options’ order', async ({
  page,
  browserName,
}) => {
  await mount(page)
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const name of ['Mine', 'Flagged', 'Late']) {
    await page.keyboard.press(tab)
    await expect(pill(page, name)).toBeFocused()
  }
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await pill(page, 'Late').focus()
  await page.keyboard.press('Space')
  await pill(page, 'Mine').focus()
  await page.keyboard.press('Enter')
  await expect(pill(page, 'Mine')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Space')
  await expect(pill(page, 'Mine')).toHaveAttribute('aria-pressed', 'false')
  expect(await calls(page)).toEqual([
    [['late']],
    [['mine', 'late']],
    [['late']],
  ])
})

test('controlled, it reports a press and shows only the value it is given', async ({
  page,
}) => {
  await mount(page, { value: ['mine'] })
  await pill(page, 'Late').click()
  expect(await calls(page)).toEqual([[['mine', 'late']]])
  await expect(pill(page, 'Late')).toHaveAttribute('aria-pressed', 'false')
  await expect(pill(page, 'Mine')).toHaveAttribute('aria-pressed', 'true')
})

test('a form submits one name=value per pressed option, and none for the rest', async ({
  page,
}) => {
  await mount(page)
  expect(await submitted(page)).toEqual([])
  await pill(page, 'Late').click()
  await pill(page, 'Mine').click()
  expect(await submitted(page)).toEqual([
    ['only', 'mine'],
    ['only', 'late'],
  ])
  await pill(page, 'Mine').click()
  expect(await submitted(page)).toEqual([['only', 'late']])
})

test('a disabled option or group cannot be pressed', async ({ page }) => {
  await mount(page, {
    options: [
      { value: 'mine', label: 'Mine', disabled: true },
      { value: 'flagged', label: 'Flagged' },
    ],
  })
  await expect(pill(page, 'Mine')).toBeDisabled()
  await mount(page, { disabled: true, defaultValue: ['mine'] })
  await expect(pill(page, 'Flagged')).toBeDisabled()
  expect(await submitted(page)).toEqual([])
})

test('pressing changes no element width', async ({ page }) => {
  await mount(page)
  await withRealBold(page)
  const everything = page.locator('.mc-toggle-row, .mc-toggle')
  await expectSteadyWidth(everything, () => pill(page, 'Flagged').click())
  await expectSteadyWidth(everything, () => pill(page, 'Flagged').click())
})

test('pills stand apart, each with its own border and a gap between them', async ({
  page,
}) => {
  await mount(page, { defaultValue: ['mine'] })
  const { gaps, borders, pressed } = await page.evaluate(() => {
    const pills = [...document.querySelectorAll('.mc-toggle')]
    const rects = pills.map((el) => el.getBoundingClientRect())
    return {
      gaps: rects.slice(1).map((r, i) => r.left - rects[i]!.right),
      borders: pills.map((el) => getComputedStyle(el).borderTopWidth),
      pressed: pills.map((el) => {
        const s = getComputedStyle(el)
        return [s.borderTopColor, s.backgroundColor]
      }),
    }
  })
  for (const gap of gaps) expect(gap).toBeGreaterThan(0)
  expect(borders).toEqual(['1px', '1px', '1px'])
  expect(pressed[0]).not.toEqual(pressed[1])
  expect(pressed[1]).toEqual(pressed[2])
})

test('a hovered pressed pill keeps its tint fill', async ({ page }) => {
  await mount(page, { defaultValue: ['mine'] })
  const fill = () =>
    pill(page, 'Mine').evaluate((el) => getComputedStyle(el).backgroundColor)
  const before = await fill()
  await pill(page, 'Mine').hover()
  expect(await fill()).toBe(before)
})

test('a pressed option says so in words, and an unpressed one does not', async ({
  page,
}) => {
  await mount(page, { defaultValue: ['mine'] })
  await expectSaidInWords(pill(page, 'Mine'), ['Mine', 'pressed'])
  await expect(
    expectSaidInWords(pill(page, 'Late'), 'pressed'),
  ).rejects.toThrow(/said in words/)
})

test('the focus ring shows on the focused pill, in light and dark', async ({
  page,
  browserName,
}) => {
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    const ring = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement!)
      return [s.outlineStyle, s.outlineWidth]
    })
    expect(ring, scheme).toEqual(['solid', '2px'])
  }
})

test(
  'axe passes with none, some and all pressed, and one disabled, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const [state, props] of [
      ['none pressed', {}],
      ['some pressed', { defaultValue: ['mine', 'late'] }],
      ['all pressed', { defaultValue: ['mine', 'flagged', 'late'] }],
      [
        'one disabled',
        {
          defaultValue: ['mine'],
          options: [
            { value: 'mine', label: 'Mine' },
            { value: 'flagged', label: 'Flagged', disabled: true },
          ],
        },
      ],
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
  },
)
