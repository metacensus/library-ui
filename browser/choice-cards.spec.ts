import { expect, test, type Page } from '@playwright/test'
import { createElement, type ComponentProps } from 'react'
import { renderToString } from 'react-dom/server'
import { ChoiceCards, type Tone } from '@metacensus/library-ui'
import {
  expectChoiceAxe,
  expectNullAndUndefinedValue,
  type ChoiceHarness,
} from './rules/choice'
import { expectSteadyWidth } from './rules/steady'

const TONES: Tone[] = ['positive', 'progress', 'caution', 'problem', 'neutral']

const verdict = {
  label: 'What does this passage do for the claim?',
  name: 'verdict',
  options: [
    { value: 'supports', label: 'Supports', description: 'Says what it says.' },
    { value: 'qualifies', label: 'Qualifies', description: 'Agrees in part.' },
    { value: 'weak', label: 'Weak', description: 'Touches the claim.' },
    { value: 'contradicts', label: 'Contradicts', description: 'Says no.' },
    { value: 'unrelated', label: 'Not about this', description: 'Drop it.' },
  ].map((option, i) => ({ ...option, tone: TONES[i] })),
}

/** The group between two stops, a StatusLine after it, `props` over its own;
 *  each `onChange` and `onCommit` is logged to `window.calls`; resolves once
 *  React commits it. */
const mount = (page: Page, props: object = {}) =>
  page.evaluate(
    ({ verdict, props }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Verdict'),
          h('a', { href: '#' }, 'Before'),
          h(ui.ChoiceCards, {
            ...verdict,
            'aria-describedby': 'verdict-status',
            ...props,
            onChange: (v: string) => calls.push(['change', v]),
            onCommit: (v: string) => calls.push(['commit', v]),
          }),
          h(ui.StatusLine, {
            id: 'verdict-status',
            state: 'done',
            children: 'Saved. Your verdict is up to date.',
          }),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    { verdict, props },
  )

/** The group on the server, left unhydrated, in a form between two stops. */
const unhydrated = (page: Page) =>
  page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML =
        `<main><h1>Verdict</h1><a href="#">Before</a><form>${html}</form><a href="#">After</a></main>`
    },
    renderToString(
      createElement(ChoiceCards, { ...verdict, defaultValue: 'supports' }),
    ),
  )

const group = (page: Page) => page.getByRole('group', { name: verdict.label })
const card = (page: Page, name: string) =>
  group(page).getByRole('radio', { name })
const calls = (page: Page) => page.evaluate(() => window.calls)
const tab = (browserName: string) =>
  browserName === 'webkit' ? 'Alt+Tab' : 'Tab'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('each card is named by its label alone and described by its sentence, and the group by its label and the StatusLine after it', async ({
  page,
}) => {
  await mount(page)
  for (const o of verdict.options) {
    await expect(card(page, o.label)).toHaveAccessibleName(o.label)
    await expect(card(page, o.label)).toHaveAccessibleDescription(o.description)
  }
  await card(page, 'Supports').focus()
  await expect(group(page)).toHaveAccessibleDescription(
    'Saved. Your verdict is up to date.',
  )
})

test('each tone draws its bar, its label’s ink and its wash from its own roles, a card with no tone is neutral, and choosing keeps every width', async ({
  page,
}) => {
  await mount(page, {
    options: [
      ...verdict.options.slice(0, 4),
      { value: 'unrelated', label: 'Not about this', description: 'Drop it.' },
    ],
  })
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    for (const [i, tone] of TONES.entries()) {
      const label = verdict.options[i]!.label
      await card(page, label).check()
      const drawn = await card(page, label).evaluate((input, tone) => {
        const probe = document.body.appendChild(document.createElement('i'))
        const role = (name: string) => {
          probe.style.color = `var(--mc-tone-${tone}-${name})`
          return getComputedStyle(probe).color
        }
        const el = input.closest('label')!
        const style = getComputedStyle(el)
        const out = {
          ink: role('ink'),
          fill: role('fill'),
          bar: style.borderLeftColor,
          label: getComputedStyle(el.querySelector('.mc-choice-card-label')!)
            .color,
          chosenFill: style.backgroundColor,
          outline: [style.outlineStyle, style.outlineColor],
          unchosen: getComputedStyle(
            el.parentElement!.querySelector(
              '.mc-choice-card:not(:has(:checked))',
            )!,
          ).backgroundImage,
        }
        probe.remove()
        return out
      }, tone)
      const at = `${tone}, ${scheme}`
      expect(drawn.bar, at).toBe(drawn.ink)
      expect(drawn.label, at).toBe(drawn.ink)
      expect(drawn.chosenFill, at).toBe(drawn.fill)
      expect(drawn.outline, at).toEqual(['solid', drawn.ink])
      expect(drawn.unchosen, at).toContain('linear-gradient')
    }
  }
  const everything = page.locator(
    '.mc-choice-cards-body, .mc-choice-cards-grid, .mc-choice-card',
  )
  await expectSteadyWidth(everything, () => page.getByText('Qualifies').click())
  await expectSteadyWidth(everything, () => page.getByText('Supports').click())
})

test('before hydration, a click and an arrow key check a card, Tab leaves, and the form submits it', async ({
  page,
  browserName,
}) => {
  await unhydrated(page)
  await expect(group(page)).toBeAttached()
  await page.getByText('Qualifies').click()
  await expect(card(page, 'Qualifies')).toBeChecked()
  await card(page, 'Qualifies').focus()
  await page.keyboard.press('ArrowDown')
  await expect(card(page, 'Weak')).toBeChecked()
  expect(
    await page.evaluate(() => [
      ...new FormData(document.querySelector('form')!),
    ]),
  ).toEqual([['verdict', 'weak']])
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('hydrated, onChange fires once per change, and arrows skip a disabled card and a disabled group is skipped', async ({
  page,
}) => {
  await mount(page, {
    defaultValue: 'supports',
    options: verdict.options.map((o) =>
      o.value === 'qualifies' ? { ...o, disabled: true } : o,
    ),
  })
  await card(page, 'Supports').focus()
  await page.keyboard.press('ArrowDown')
  await expect(card(page, 'Weak')).toBeChecked()
  expect((await calls(page)).filter(([kind]) => kind === 'change')).toEqual([
    ['change', 'weak'],
  ])
  await page.goto('/')
  await mount(page, { defaultValue: 'supports', disabled: true })
  await page.getByText('Weak').click({ force: true })
  await expect(card(page, 'Weak')).toBeDisabled()
  await expect(card(page, 'Weak')).not.toBeChecked()
  expect(await calls(page)).toEqual([])
  await page.keyboard.press('Tab')
  await expect(group(page).locator(':focus')).toHaveCount(0)
})

test('onCommit fires once on a click', async ({ page }) => {
  await mount(page)
  await page.getByText('Qualifies').click()
  expect(await calls(page)).toEqual([
    ['change', 'qualifies'],
    ['commit', 'qualifies'],
  ])
  // Clicking the chosen card changes nothing.
  await page.getByText('Qualifies').click()
  expect((await calls(page)).length).toBe(2)
})

test('onCommit fires on Space or Enter after arrows, and never while arrows move the choice', async ({
  page,
}) => {
  await mount(page, { defaultValue: 'supports' })
  await card(page, 'Supports').focus()
  for (const name of ['Qualifies', 'Weak', 'Contradicts']) {
    await page.keyboard.press('ArrowDown')
    await expect(card(page, name)).toBeChecked()
  }
  expect((await calls(page)).map(([kind]) => kind)).toEqual([
    'change',
    'change',
    'change',
  ])
  await page.keyboard.press('Space')
  expect((await calls(page)).slice(3)).toEqual([['commit', 'contradicts']])
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  expect((await calls(page)).slice(4)).toEqual([
    ['change', 'weak'],
    ['commit', 'weak'],
  ])
  // Nothing changed since: another press commits nothing.
  await page.keyboard.press('Space')
  await page.keyboard.press('Enter')
  expect((await calls(page)).length).toBe(6)
})

test('onCommit fires once when focus leaves the group after its choice changed, and not when it did not', async ({
  page,
  browserName,
}) => {
  await mount(page, { defaultValue: 'supports' })
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(card(page, 'Supports')).toBeFocused()
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  expect(await calls(page)).toEqual([])
  await page.keyboard.press(`Shift+${tab(browserName)}`)
  await expect(card(page, 'Supports')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  expect((await calls(page)).map(([kind]) => kind)).toEqual([
    'change',
    'change',
  ])
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  expect((await calls(page)).slice(2)).toEqual([['commit', 'weak']])
})

test('a click after arrows commits once, with the clicked card', async ({
  page,
}) => {
  await mount(page, { defaultValue: 'supports' })
  await card(page, 'Supports').focus()
  await page.keyboard.press('ArrowDown')
  await page.getByText('Contradicts').click()
  await page.getByRole('link', { name: 'After' }).focus()
  expect((await calls(page)).filter(([kind]) => kind === 'commit')).toEqual([
    ['commit', 'contradicts'],
  ])
})

test('a press in the gap after arrows leaves the group, and commits', async ({
  page,
}) => {
  await mount(page, { defaultValue: 'supports' })
  await page.setViewportSize({ width: 1000, height: 800 })
  await card(page, 'Supports').focus()
  await page.keyboard.press('ArrowDown')
  const [a, b] = await page
    .locator('.mc-choice-card')
    .evaluateAll((els) =>
      els.slice(0, 2).map((el) => el.getBoundingClientRect().toJSON()),
    )
  await page.mouse.click((a.right + b.left) / 2, a.top + a.height / 2)
  await expect
    .poll(() => calls(page))
    .toEqual([
      ['change', 'qualifies'],
      ['commit', 'qualifies'],
    ])
})

test('the cards stack one per row below 24rem of the group’s width, and sit side by side above it', async ({
  page,
}) => {
  const tops = async (width: string) => {
    await page.evaluate((width) => {
      document.querySelector('main')!.style.width = width
    }, width)
    return page
      .locator('.mc-choice-card')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  }
  await mount(page)
  const narrow = await tops('23rem')
  expect(new Set(narrow).size).toBe(5)
  const wide = await tops('50rem')
  expect(new Set(wide).size).toBeLessThan(5)
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await mount(page)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true)
  const tops = await page
    .locator('.mc-choice-card')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(5)
})

const choice: ChoiceHarness = {
  mount,
  changes: async (page) =>
    (await calls(page))
      .filter(([kind]) => kind === 'change')
      .map(([, value]) => [value]),
  mountInField: (page, error) =>
    page.evaluate(
      ({ verdict, error }) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Verdict'),
            h(ui.Field, { error, children: h(ui.ChoiceCards, verdict) }),
          ),
        )
      },
      { verdict, error },
    ),
  group: verdict.label,
  option: { name: 'Contradicts', value: 'contradicts' },
  states: [
    ['each tone shown', {}],
    ['none chosen', { value: null }],
    ['one chosen', { defaultValue: 'qualifies' }],
    ['the group disabled', { disabled: true }],
  ],
}

test('with value null, nothing is checked and a click reports without checking; with value undefined, a click checks', async ({
  page,
}) => {
  await expectNullAndUndefinedValue(page, choice)
})

test('axe passes with each tone shown, one chosen and the group disabled, and in an invalid Field, in light and dark', async ({
  page,
}) => {
  await expectChoiceAxe(page, choice)
})

// Checked by `make typecheck`: a card needs its sentence, a tone is a `Tone`,
// and an option's label is a string.
export const typeChecks: ComponentProps<typeof ChoiceCards>[] = [
  {
    label: 'Verdict',
    options: [
      // @ts-expect-error a card without its description.
      { value: 'a', label: 'A' },
      // @ts-expect-error a tone the library does not have.
      { value: 'b', label: 'B', description: 'B.', tone: 'purple' },
      {
        value: 'c',
        // @ts-expect-error a label that is not a string.
        label: createElement('em', null, 'C'),
        description: 'C.',
      },
    ],
  },
]
