import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { createElement, type ComponentProps } from 'react'
import { renderToString } from 'react-dom/server'
import { Choice, type Tone } from '@metacensus/library-ui'
import {
  expectChoiceAxe,
  expectChoiceOnFirstLine,
  expectDrawnChoice,
  expectNullAndUndefinedValue,
  type ChoiceHarness,
} from './rules/choice'
import {
  expectFadeOnly,
  expectInstant,
  landed,
  slow,
  stops,
} from './rules/motion'
import { settled } from './rules/press'
import {
  expectSteadyText,
  expectSteadyWidth,
  withRealBold,
} from './rules/steady'
import { expectSaidInWords } from './rules/words'
import { focusByKeyboard } from './rules/ring'

/** Each property `locator` transitions, with its duration in ms. Read as a
 *  duration, not a running transition: a slow runner can see one end before
 *  it is read. */
const transitions = (locator: Locator) =>
  locator.evaluate((el) => {
    const style = getComputedStyle(el)
    const durations = style.transitionDuration.split(', ')
    return Object.fromEntries(
      style.transitionProperty
        .split(', ')
        .map((property, i) => [
          property,
          parseFloat(durations[i % durations.length]!) * 1000,
        ]),
    )
  })

test.describe('a list of radios', () => {
  /** Mounts a group mixing described and undescribed options, a plain group
   *  beside it, and resolves once React commits them. */
  const mount = async (page: Page) => {
    await page.goto('/')
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Radios'),
          h(ui.Choice, {
            label: 'Described',
            name: 'described',
            options: [
              { value: 'a', label: 'Option A', description: 'What A means.' },
              { value: 'b', label: 'Option B', description: 'What B means.' },
              { value: 'c', label: 'Option C' },
            ],
          }),
          h(ui.Choice, {
            label: 'Plain',
            name: 'plain',
            options: [
              { value: 'a', label: 'Option A' },
              { value: 'b', label: 'Option B' },
            ],
          }),
        ),
      )
    })
  }

  const described = (page: Page) =>
    page.getByRole('group', { name: 'Described' })
  const plain = (page: Page) => page.getByRole('group', { name: 'Plain' })
  const ring = (page: Page) =>
    page.evaluate(() => {
      const s = getComputedStyle(document.activeElement!)
      return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset]
    })

  test('a radio is named by its label alone and described by its description', async ({
    page,
  }) => {
    await mount(page)
    const group = described(page)
    for (const name of ['A', 'B']) {
      const radio = group.getByRole('radio', { name: `Option ${name}` })
      await expect(radio).toHaveAccessibleName(`Option ${name}`)
      await expect(radio).toHaveAccessibleDescription(`What ${name} means.`)
    }
    const bare = group.getByRole('radio', { name: 'Option C' })
    await expect(bare).toHaveAccessibleName('Option C')
    await expect(bare).toHaveAccessibleDescription('')
  })

  test('arrows move the check across described and undescribed options, and Tab leaves the group', async ({
    page,
    browserName,
  }) => {
    await mount(page)
    const group = described(page)
    await group.getByRole('radio', { name: 'Option A' }).focus()
    for (const name of ['Option B', 'Option C']) {
      await page.keyboard.press('ArrowDown')
      await expect(group.getByRole('radio', { name })).toBeFocused()
      await expect(group.getByRole('radio', { name })).toBeChecked()
    }
    await page.keyboard.press('ArrowUp')
    await expect(group.getByRole('radio', { name: 'Option B' })).toBeChecked()
    // WebKit tabs to controls only with Alt.
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(
      plain(page).getByRole('radio', { name: 'Option A' }),
    ).toBeFocused()
  })

  test("a described radio's focus ring is a plain radio's", async ({
    page,
  }) => {
    await mount(page)
    await focusByKeyboard(plain(page).getByRole('radio', { name: 'Option A' }))
    const expected = await ring(page)
    expect(expected.slice(0, 2)).toEqual(['solid', '2px'])
    await focusByKeyboard(
      described(page).getByRole('radio', { name: 'Option A' }),
    )
    expect(await ring(page)).toEqual(expected)
    await page.keyboard.press('ArrowDown')
    expect(await ring(page)).toEqual(expected)
  })

  test('with the head script run, a clicked radio shows no ring, and an arrow key brings it back', async ({
    page,
  }) => {
    await mount(page)
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    const group = plain(page)
    const clicked = group.getByRole('radio', { name: 'Option A' })
    await group.getByText('Option A').click()
    await expect(clicked).toBeChecked()
    // Whether the click focused it is the engine's: Safari's does not.
    expect(
      await clicked.evaluate((el) => getComputedStyle(el).outlineStyle),
    ).toBe('none')
    await clicked.focus()
    await page.keyboard.press('ArrowDown')
    await expect(group.getByRole('radio', { name: 'Option B' })).toBeFocused()
    expect((await ring(page)).slice(0, 2)).toEqual(['solid', '2px'])
  })

  test("a radio's dot closes in over a press, as its fill does, and lands at once after a key", async ({
    page,
  }) => {
    await mount(page)
    const radio = plain(page).getByRole('radio', { name: 'Option B' })
    expect(await transitions(radio)).toMatchObject({
      'background-color': 120,
      'box-shadow': 120,
    })
    await page.evaluate(
      () => (document.documentElement.dataset.mcInput = 'key'),
    )
    expect(await transitions(radio)).toMatchObject({ 'box-shadow': 0 })
    await page.evaluate(() => delete document.documentElement.dataset.mcInput)
  })

  test("the radio sits on its label's line, and a click on the description checks it", async ({
    page,
  }) => {
    await mount(page)
    const group = described(page)
    const radio = (await group
      .getByRole('radio', { name: 'Option B' })
      .boundingBox())!
    const label = (await group
      .getByText('Option B', { exact: true })
      .boundingBox())!
    const centre = radio.y + radio.height / 2
    expect(centre).toBeGreaterThanOrEqual(label.y)
    expect(centre).toBeLessThanOrEqual(label.y + label.height)

    await group.getByText('What B means.').click()
    await expect(group.getByRole('radio', { name: 'Option B' })).toBeChecked()
  })

  test('a described radio is drawn, and sits on the first line of its label', async ({
    page,
  }) => {
    await mount(page)
    const group = described(page)
    for (const name of ['A', 'B', 'C'])
      await expectChoiceOnFirstLine(
        group.getByRole('radio', { name: `Option ${name}` }),
      )
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await expectDrawnChoice(
        group.getByRole('radio', { name: 'Option A' }),
        'unchecked',
        scheme,
      )
      await group.getByRole('radio', { name: 'Option B' }).check()
      await expectDrawnChoice(
        group.getByRole('radio', { name: 'Option B' }),
        'checked',
        scheme,
      )
    }
  })

  for (const scheme of ['light', 'dark'] as const) {
    test(`a group inside a Field with an error draws its radios invalid in ${scheme}`, async ({
      page,
    }) => {
      // The scheme first, so no border transition is under way when it is read.
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/')
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Radios'),
            h(ui.Field, {
              error: 'Choose one.',
              children: h(ui.Choice, {
                label: 'Invalid',
                name: 'invalid',
                options: [
                  { value: 'a', label: 'Option A' },
                  { value: 'b', label: 'Option B' },
                ],
              }),
            }),
          ),
        )
      })
      const radio = page.getByRole('radio', { name: 'Option A' })
      await expect(radio).toHaveAttribute('aria-invalid', 'true')
      await expectDrawnChoice(radio, 'invalid', scheme)
    })
  }

  test('both groups pass axe on both grounds', async ({ page }) => {
    await mount(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    }
  })

  const plan = {
    label: 'Plan',
    name: 'plan',
    options: [
      { value: 'basic', label: 'Basic' },
      { value: 'plus', label: 'Plus' },
      { value: 'pro', label: 'Pro' },
    ],
  }

  /** Mounts Plan with `props`, its `onChange` logged to `window.calls`, and
   *  resolves once React commits it. */
  const mountPlan = async (page: Page, props: object) => {
    await page.goto('/')
    await page.evaluate(
      ({ plan, props }) => {
        const { ui, h, mount } = window.harness
        const calls: unknown[][] = (window.calls = [])
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Plan'),
            h(ui.Choice, {
              ...plan,
              ...props,
              onChange: (v: string) => calls.push([v]),
            }),
          ),
        )
      },
      { plan, props },
    )
  }

  const option = (page: Page, name: string) => page.getByRole('radio', { name })
  const calls = (page: Page) => page.evaluate(() => window.calls)

  test('before hydration, a click and an arrow key check an option, Tab leaves, and the form submits it', async ({
    page,
    browserName,
  }) => {
    await page.goto('/')
    await page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML =
          `<main><h1>Plan</h1><form>${html}</form><a href="#">After</a></main>`
      },
      renderToString(createElement(Choice, plan)),
    )
    await expect(page.getByRole('group', { name: 'Plan' })).toBeAttached()
    await page.getByText('Basic').click()
    await expect(option(page, 'Basic')).toBeChecked()
    await option(page, 'Basic').focus()
    await page.keyboard.press('ArrowDown')
    await expect(option(page, 'Plus')).toBeChecked()
    expect(
      await page.evaluate(() => [
        ...new FormData(document.querySelector('form')!),
      ]),
    ).toEqual([['plan', 'plus']])
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  })

  test('hydrated, onChange fires once per change, arrows skip a disabled option, and choosing moves no width', async ({
    page,
  }) => {
    await mountPlan(page, {
      defaultValue: 'basic',
      options: [
        { value: 'basic', label: 'Basic' },
        { value: 'plus', label: 'Plus', disabled: true },
        { value: 'pro', label: 'Pro' },
      ],
    })
    await option(page, 'Basic').focus()
    await withRealBold(page)
    await expectSteadyText(page.locator('label'), () =>
      expectSteadyWidth(page.locator('fieldset, label'), () =>
        page.keyboard.press('ArrowDown'),
      ),
    )
    await expect(option(page, 'Pro')).toBeChecked()
    expect(await calls(page)).toEqual([['pro']])
    await expectSaidInWords(option(page, 'Pro'), ['Pro', 'checked'])
  })

  /** Plan mounted in a Field whose error is `error`. */
  const mountPlanInField = (page: Page, error: string) =>
    page.evaluate(
      ({ plan, error }) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Plan'),
            h(ui.Field, { error, children: h(ui.Choice, plan) }),
          ),
        )
      },
      { plan, error },
    )

  const choice: ChoiceHarness = {
    mount: mountPlan,
    mountInField: mountPlanInField,
    group: 'Plan',
    option: { name: 'Pro', value: 'pro' },
    states: [
      ['none chosen', { value: null }],
      ['one chosen', { defaultValue: 'plus' }],
      [
        'one disabled',
        {
          options: [
            { value: 'basic', label: 'Basic' },
            { value: 'plus', label: 'Plus', disabled: true },
          ],
        },
      ],
      ['the group disabled', { disabled: true }],
    ],
  }

  test('with value null, nothing is checked and a click reports without checking; with value undefined, a click checks', async ({
    page,
  }) => {
    await expectNullAndUndefinedValue(page, choice)
  })

  test('axe passes with none, one and a disabled option chosen, and in an invalid Field, in light and dark', async ({
    page,
  }) => {
    await expectChoiceAxe(page, choice)
  })

  // Checked by `make typecheck`: the group is named by `label`, never `legend`,
  // and an option's label is a string.
})

test.describe('a list of checkboxes', () => {
  const plan = {
    label: 'Plan',
    name: 'plan',
    options: [
      { value: 'basic', label: 'Basic', description: 'Free.' },
      { value: 'plus', label: 'Plus' },
      { value: 'pro', label: 'Pro' },
    ],
  }

  /** Mounts Plan with `props`, its `onChange` logged to `window.calls`, and
   *  resolves once React commits it. */
  const mountPlan = async (page: Page, props: object) => {
    await page.goto('/')
    await page.evaluate(
      ({ plan, props }) => {
        const { ui, h, mount } = window.harness
        const calls: unknown[][] = (window.calls = [])
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Plan'),
            h(
              'form',
              null,
              h(ui.Choice, {
                multiple: true,
                ...plan,
                ...props,
                onChange: (v: string[]) => calls.push([v]),
              }),
            ),
          ),
        )
      },
      { plan, props },
    )
  }

  const box = (page: Page, name: string) => page.getByRole('checkbox', { name })
  const calls = (page: Page) => page.evaluate(() => window.calls)
  const submitted = (page: Page) =>
    page.evaluate(() => [...new FormData(document.querySelector('form')!)])

  test('the legend names the group, and each box is named by its label and described by its description', async ({
    page,
  }) => {
    await mountPlan(page, {})
    await expect(page.getByRole('group', { name: 'Plan' })).toBeVisible()
    await expect(box(page, 'Basic')).toHaveAccessibleName('Basic')
    await expect(box(page, 'Basic')).toHaveAccessibleDescription('Free.')
    await expect(box(page, 'Plus')).toHaveAccessibleName('Plus')
    await expect(box(page, 'Plus')).toHaveAccessibleDescription('')
    await expectChoiceOnFirstLine(box(page, 'Basic'))
  })

  test('each box is a Tab stop, Space toggles it, and onChange reports the checked values in the options’ order', async ({
    page,
    browserName,
  }) => {
    await mountPlan(page, {})
    const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
    await box(page, 'Basic').focus()
    await page.keyboard.press('Space')
    await page.keyboard.press(tab)
    await expect(box(page, 'Plus')).toBeFocused()
    await page.keyboard.press(tab)
    await page.keyboard.press('Space')
    await box(page, 'Plus').focus()
    await page.keyboard.press('Space')
    await expect(box(page, 'Basic')).toBeChecked()
    await expect(box(page, 'Plus')).toBeChecked()
    await expect(box(page, 'Pro')).toBeChecked()
    // Pro was checked before Plus; the order is the options'.
    expect(await calls(page)).toEqual([
      [['basic']],
      [['basic', 'pro']],
      [['basic', 'plus', 'pro']],
    ])
    await box(page, 'Plus').uncheck()
    expect((await calls(page)).at(-1)).toEqual([['basic', 'pro']])
  })

  test('controlled, [] checks none and a click reports without checking; undefined leaves the boxes to the user', async ({
    page,
  }) => {
    await mountPlan(page, { value: [] })
    await expect(page.locator('input:checked')).toHaveCount(0)
    await page.getByText('Plus', { exact: true }).click()
    expect(await calls(page)).toEqual([[['plus']]])
    await expect(page.locator('input:checked')).toHaveCount(0)

    await mountPlan(page, { value: ['pro'] })
    await expect(box(page, 'Pro')).toBeChecked()
    await page.getByText('Plus', { exact: true }).click()
    expect(await calls(page)).toEqual([[['plus', 'pro']]])
    await expect(box(page, 'Plus')).not.toBeChecked()

    await mountPlan(page, { value: undefined })
    await page.getByText('Plus', { exact: true }).click()
    await expect(box(page, 'Plus')).toBeChecked()
  })

  test('a form submits name=value for each checked box, before hydration too', async ({
    page,
  }) => {
    await mountPlan(page, { defaultValue: ['plus', 'pro'] })
    expect(await submitted(page)).toEqual([
      ['plan', 'plus'],
      ['plan', 'pro'],
    ])
    await page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML =
          `<main><h1>Plan</h1><form>${html}</form></main>`
      },
      renderToString(
        createElement(Choice, { ...plan, multiple: true, name: undefined }),
      ),
    )
    await page.getByText('Plus', { exact: true }).click()
    await page.getByText('Pro', { exact: true }).click()
    const [first, second] = await submitted(page)
    expect(first![1]).toBe('plus')
    expect(second![1]).toBe('pro')
    expect(first![0]).toBeTruthy()
    expect(first![0]).toBe(second![0])
  })

  test('its ref is the first box, so focusing it focuses that box', async ({
    page,
  }) => {
    await page.goto('/')
    await page.evaluate((plan) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.Choice, {
          multiple: true,
          ...plan,
          ref: (el: HTMLInputElement | null) => el?.focus(),
        }),
      )
    }, plan)
    await expect(box(page, 'Basic')).toBeFocused()
  })

  test('disabled disables every box, and one disabled option only itself', async ({
    page,
  }) => {
    await mountPlan(page, { disabled: true })
    await expect(page.locator('input:disabled')).toHaveCount(3)
    await mountPlan(page, {
      options: [
        { value: 'basic', label: 'Basic' },
        { value: 'plus', label: 'Plus', disabled: true },
      ],
    })
    await expect(box(page, 'Plus')).toBeDisabled()
    await expect(box(page, 'Basic')).toBeEnabled()
  })

  const mountPlanInField = (page: Page, error: string) =>
    page.evaluate(
      ({ plan, error }) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Plan'),
            h(ui.Field, {
              error,
              children: h(ui.Choice, { ...plan, multiple: true }),
            }),
          ),
        )
      },
      { plan, error },
    )

  for (const scheme of ['light', 'dark'] as const) {
    test(`inside a Field with an error, the fieldset is described by it and each box is drawn invalid in ${scheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await page.goto('/')
      await mountPlanInField(page, 'Pick one')
      await expect(
        page.getByRole('group', { name: 'Plan' }),
      ).toHaveAccessibleDescription('Pick one')
      for (const name of ['Basic', 'Plus', 'Pro'])
        await expect(box(page, name)).toHaveAttribute('aria-invalid', 'true')
      await expectDrawnChoice(box(page, 'Plus'), 'invalid', scheme)
    })

    test(`a box is drawn unchecked and checked in ${scheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await mountPlan(page, {})
      await expectDrawnChoice(box(page, 'Plus'), 'unchecked', scheme)
      await box(page, 'Plus').check()
      await expectDrawnChoice(box(page, 'Plus'), 'checked', scheme)
    })
  }

  const choice: ChoiceHarness = {
    mount: mountPlan,
    mountInField: mountPlanInField,
    group: 'Plan',
    option: { name: 'Pro', value: 'pro' },
    states: [
      ['none checked', { value: [] }],
      ['some checked', { defaultValue: ['plus', 'pro'] }],
      [
        'one disabled',
        {
          options: [
            { value: 'basic', label: 'Basic' },
            { value: 'plus', label: 'Plus', disabled: true },
          ],
        },
      ],
      ['the group disabled', { disabled: true }],
    ],
  }

  test('axe passes in each state and in an invalid Field, in light and dark', async ({
    page,
  }) => {
    await expectChoiceAxe(page, choice)
  })
})

test.describe('segments', () => {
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
   *  `window.calls`, and resolves once React commits it. */
  const mount = (page: Page, props: object = { defaultValue: 'week' }) =>
    page.evaluate(
      ({ span, props }) => {
        const { ui, h, mount } = window.harness
        const calls: unknown[][] = (window.calls = [])
        return mount(
          h(
            'main',
            null,
            h('h1', null, 'Span'),
            h('a', { href: '#' }, 'Before'),
            h(ui.Choice, {
              look: 'segments',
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

  /** Span rendered on the server and left unhydrated, in a form between two
   *  stops. */
  const unhydrated = (page: Page) =>
    page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML =
          `<main><h1>Span</h1><a href="#">Before</a><form>${html}</form><a href="#">After</a></main>`
      },
      renderToString(
        createElement(Choice, {
          look: 'segments',
          ...span,
          defaultValue: 'week',
        }),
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
    // The thumb, filled solid, sits under the checked segment.
    await landed(page)
    const { fill, solid, thumb, segments } = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'))
      probe.style.background = 'var(--mc-fill-solid)'
      const solid = getComputedStyle(probe).backgroundColor
      probe.remove()
      const thumb = document.querySelector('.mc-segments-thumb')!
      return {
        fill: getComputedStyle(thumb).backgroundColor,
        solid,
        thumb: thumb.getBoundingClientRect().left,
        segments: Array.from(
          document.querySelectorAll('.mc-segment'),
          (el) => el.getBoundingClientRect().left,
        ),
      }
    })
    expect(fill).toBe(solid)
    expect(thumb).toBeCloseTo(segments[1]!, 0)
    await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
    await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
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
      const s = getComputedStyle(
        document.activeElement!.closest('.mc-segment')!,
      )
      return [s.outlineStyle, s.outlineWidth]
    })

  for (const hydrated of [true, false]) {
    test(`${hydrated ? 'hydrated' : 'before hydration'}, the focus ring shows`, async ({
      page,
    }) => {
      await (hydrated ? mount(page) : unhydrated(page))
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await focusByKeyboard(page.locator('input:not(:checked)').first())
        expect(await ring(page), scheme).toEqual(['solid', '2px'])
        await page.keyboard.press('ArrowRight')
        expect(await ring(page), scheme).toEqual(['solid', '2px'])
      }
    })
  }

  const choice: ChoiceHarness = {
    mount: (page, props) => mount(page, props),
    mountInField: (page, error) =>
      page.evaluate(
        ({ span, error }) => {
          const { ui, h, mount } = window.harness
          return mount(
            h(
              'main',
              null,
              h('h1', null, 'Span'),
              h(ui.Field, {
                error,
                children: h(ui.Choice, { look: 'segments', ...span }),
              }),
            ),
          )
        },
        { span, error },
      ),
    group: 'Span',
    option: { name: 'Month', value: 'month' },
    states: [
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
    ],
  }

  test('with value null, nothing is checked and a click reports without checking; with value undefined, a click checks', async ({
    page,
  }) => {
    await expectNullAndUndefinedValue(page, choice)
  })

  test('axe passes with none, one and a disabled option chosen, and in an invalid Field, in light and dark', async ({
    page,
  }) => {
    await expectChoiceAxe(page, choice)
  })

  test('the label sits a gap within (0.5rem) above the row, its text at the row’s start', async ({
    page,
  }) => {
    await mount(page)
    const { gap, indent } = await page.evaluate(() => {
      const legend = document.querySelector('legend')!
      const row = document
        .querySelector('.mc-segments')!
        .getBoundingClientRect()
      const text = document.createRange()
      text.selectNodeContents(legend)
      const label = text.getBoundingClientRect()
      return {
        gap: row.top - legend.getBoundingClientRect().bottom,
        indent: label.left - row.left,
      }
    })
    expect(gap).toBeCloseTo(8, 1)
    expect(indent).toBeCloseTo(0, 1)
  })

  test('choosing a segment changes no element width', async ({ page }) => {
    await mount(page)
    await withRealBold(page)
    const everything = page.locator('.mc-segments, .mc-segment, .mc-steady')
    const choose = (name: string) => async () => {
      await page.getByText(name).click()
      await settled(page)
    }
    await expectSteadyWidth(everything, choose('Month'))
    await expectSteadyWidth(everything, choose('Day'))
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

  test("the chosen label turns to the thumb's ink over a press, and at once after a key", async ({
    page,
  }) => {
    await mount(page)
    const month = page.locator('.mc-segment', { hasText: 'Month' })
    expect(await transitions(month)).toMatchObject({ color: 120, scale: 120 })
    await page.evaluate(
      () => (document.documentElement.dataset.mcInput = 'key'),
    )
    expect(await transitions(month)).toMatchObject({ color: 0 })
    await page.evaluate(() => delete document.documentElement.dataset.mcInput)
  })

  test('hovering the chosen segment keeps its fill', async ({ page }) => {
    await mount(page, { defaultValue: 'week' })
    const fill = () =>
      page
        .locator('.mc-segment:has(:checked)')
        .evaluate((el) => getComputedStyle(el).backgroundColor)
    const before = await fill()
    await page.getByText('Week').hover()
    expect(await fill()).toBe(before)
  })
})

test.describe('cards', () => {
  type CardsProps = ComponentProps<typeof Choice>

  const TONES: Tone[] = [
    'positive',
    'progress',
    'caution',
    'problem',
    'neutral',
  ]

  const verdict = {
    label: 'What does this passage do for the claim?',
    name: 'verdict',
    options: [
      {
        value: 'supports',
        label: 'Supports',
        description: 'Says what it says.',
      },
      {
        value: 'qualifies',
        label: 'Qualifies',
        description: 'Agrees in part.',
      },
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
            h(ui.Choice, {
              look: 'cards',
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
  const unhydrated = (
    page: Page,
    props: object = { defaultValue: 'supports' },
  ) =>
    page.evaluate(
      (html) => {
        document.getElementById('root')!.innerHTML =
          `<main><h1>Verdict</h1><a href="#">Before</a><form>${html}</form><a href="#">After</a></main>`
      },
      renderToString(
        createElement(Choice, {
          look: 'cards',
          ...verdict,
          ...props,
        } as CardsProps),
      ),
    )

  const group = (page: Page) => page.getByRole('group', { name: verdict.label })
  const card = (page: Page, name: string) =>
    group(page).getByRole('radio', { name })
  const box = (page: Page, name: string) =>
    group(page).getByRole('checkbox', { name })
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
      await expect(card(page, o.label)).toHaveAccessibleDescription(
        o.description,
      )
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
        {
          value: 'unrelated',
          label: 'Not about this',
          description: 'Drop it.',
        },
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
            weights: [
              ...el.parentElement!.querySelectorAll('.mc-choice-card-label'),
            ].map((l) => getComputedStyle(l).fontWeight),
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
        // One weight, the kit's labels', chosen or not: the fill and outline mark the choice.
        expect(new Set(drawn.weights), at).toEqual(new Set(['500']))
        expect(drawn.chosenFill, at).toBe(drawn.fill)
        expect(drawn.outline, at).toEqual(['solid', drawn.ink])
        expect(drawn.unchosen, at).toContain('linear-gradient')
      }
    }
    await withRealBold(page)
    const everything = page.locator(
      '.mc-choice-cards-body, .mc-choice-cards-grid, .mc-choice-card',
    )
    const labels = page.locator('.mc-choice-card-label')
    for (const name of ['Qualifies', 'Supports'])
      await expectSteadyText(labels, () =>
        expectSteadyWidth(everything, () => page.getByText(name).click()),
      )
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

  test('with multiple, Tab reaches each card in turn and Space checks and clears it, onChange reporting the checked values in the options’ order, and onCommit never fires', async ({
    page,
    browserName,
  }) => {
    await mount(page, { multiple: true })
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(tab(browserName))
    await expect(box(page, 'Supports')).toBeFocused()
    await page.keyboard.press('Space')
    await page.keyboard.press(tab(browserName))
    await page.keyboard.press(tab(browserName))
    await expect(box(page, 'Weak')).toBeFocused()
    await page.keyboard.press('Space')
    await page.keyboard.press(`Shift+${tab(browserName)}`)
    await page.keyboard.press(`Shift+${tab(browserName)}`)
    await expect(box(page, 'Supports')).toBeFocused()
    await page.keyboard.press('Space')
    expect(await calls(page)).toEqual([
      ['change', ['supports']],
      ['change', ['supports', 'weak']],
      ['change', ['weak']],
    ])
    for (let i = 0; i < 5; i++) await page.keyboard.press(tab(browserName))
    await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  })

  test('with multiple, a click on a card’s sentence checks it and a second click clears it, in any order', async ({
    page,
  }) => {
    await mount(page, { multiple: true })
    await page.getByText('Says no.').click()
    await page.getByText('Says what it says.').click()
    await page.getByText('Says no.').click()
    expect(await calls(page)).toEqual([
      ['change', ['contradicts']],
      ['change', ['supports', 'contradicts']],
      ['change', ['supports']],
    ])
    await expect(box(page, 'Supports')).toBeChecked()
    await expect(box(page, 'Contradicts')).not.toBeChecked()
  })

  test('with multiple, value [] checks nothing and a click reports without checking; with defaultValue, a click checks', async ({
    page,
  }) => {
    await mount(page, { multiple: true, value: [] })
    await expect(page.locator('input:checked')).toHaveCount(0)
    await page.getByText('Says no.').click()
    expect(await calls(page)).toEqual([['change', ['contradicts']]])
    await expect(page.locator('input:checked')).toHaveCount(0)
    await page.goto('/')
    await mount(page, { multiple: true, defaultValue: ['supports'] })
    await page.getByText('Says no.').click()
    await expect(box(page, 'Contradicts')).toBeChecked()
    await expect(box(page, 'Supports')).toBeChecked()
  })

  test('with multiple, before hydration, a click and Space toggle cards and the form submits each checked one under its name', async ({
    page,
  }) => {
    await unhydrated(page, {
      multiple: true,
      defaultValue: ['supports', 'weak'],
    })
    await expect(group(page)).toBeAttached()
    await box(page, 'Weak').focus()
    await page.keyboard.press('Space')
    await page.getByText('Says no.').click()
    expect(
      await page.evaluate(() =>
        new FormData(document.querySelector('form')!).getAll('verdict'),
      ),
    ).toEqual(['supports', 'contradicts'])
  })

  test('with multiple, each checkbox is named by its label alone and described by its sentence', async ({
    page,
  }) => {
    await mount(page, { multiple: true })
    for (const o of verdict.options) {
      await expect(box(page, o.label)).toHaveAccessibleName(o.label)
      await expect(box(page, o.label)).toHaveAccessibleDescription(
        o.description,
      )
    }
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
              h(ui.Field, {
                error,
                children: h(ui.Choice, { look: 'cards', ...verdict }),
              }),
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

  const many: ChoiceHarness = {
    ...choice,
    mount: (page, props) => mount(page, { multiple: true, ...props }),
    mountInField: (page, error) =>
      page.evaluate(
        ({ verdict, error }) => {
          const { ui, h, mount } = window.harness
          return mount(
            h(
              'main',
              null,
              h('h1', null, 'Verdict'),
              h(ui.Field, {
                error,
                children: h(ui.Choice, {
                  look: 'cards',
                  ...verdict,
                  multiple: true,
                }),
              }),
            ),
          )
        },
        { verdict, error },
      ),
    states: [
      ['none chosen', { value: [] }],
      ['several chosen', { defaultValue: ['supports', 'contradicts'] }],
      ['the group disabled', { disabled: true }],
    ],
  }

  test('with multiple, axe passes with none chosen, several chosen and the group disabled, and in an invalid Field, in light and dark', async ({
    page,
  }) => {
    await expectChoiceAxe(page, many)
  })

  // Checked by `make typecheck`: a card needs its sentence, a tone is a `Tone`,
  // and an option's label is a string.
})
test.describe('pills', () => {
  const only = {
    look: 'pills',
    label: 'Only show',
    name: 'only',
    options: [
      { value: 'mine', label: 'Mine' },
      { value: 'flagged', label: 'Flagged' },
      { value: 'late', label: 'Late' },
    ],
  }

  /** Mounts Only show with `props`, in a form between two stops, its
   *  `onChange` logged to `window.calls`. */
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
              h(ui.Choice, {
                ...(only as object),
                ...props,
                onChange: (v: string[]) => calls.push([v]),
              } as never),
            ),
            h('a', { href: '#' }, 'After'),
          ),
        )
      },
      { only, props },
    )

  const pill = (page: Page, name: string) =>
    page.getByRole('checkbox', { name, exact: true })
  const calls = (page: Page) => page.evaluate(() => window.calls)
  const submitted = (page: Page) =>
    page.evaluate(() => [...new FormData(document.querySelector('form')!)])

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('the group is named, and each pill is a native checkbox', async ({
    page,
  }) => {
    await mount(page, { defaultValue: ['flagged'] })
    const group = page.getByRole('group', { name: 'Only show' })
    await expect(group.getByRole('checkbox')).toHaveCount(3)
    await expect(group.locator('[aria-pressed]')).toHaveCount(0)
    await expect(pill(page, 'Mine')).not.toBeChecked()
    await expect(pill(page, 'Flagged')).toBeChecked()
  })

  test('each pill is a Tab stop that Space toggles, reporting the checked values in the options’ order', async ({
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
    await page.keyboard.press('Space')
    await expect(pill(page, 'Mine')).toBeChecked()
    await page.keyboard.press('Space')
    await expect(pill(page, 'Mine')).not.toBeChecked()
    expect(await calls(page)).toEqual([
      [['late']],
      [['mine', 'late']],
      [['late']],
    ])
  })

  test('a form submits one name=value per pressed pill, and none for the rest', async ({
    page,
  }) => {
    await mount(page)
    expect(await submitted(page)).toEqual([])
    await page.getByText('Late').click()
    await page.getByText('Mine').click()
    expect(await submitted(page)).toEqual([
      ['only', 'mine'],
      ['only', 'late'],
    ])
  })

  test('a disabled pill or group cannot be pressed', async ({ page }) => {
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
    const everything = page.locator('.mc-pills, .mc-pill')
    const press = async () => {
      await page.getByText('Flagged').click()
      await landed(page)
    }
    await expectSteadyWidth(everything, press)
    await expectSteadyWidth(everything, press)
  })

  test('a pressed pill takes the tint fill, the accent border and the check, and keeps the fill on hover', async ({
    page,
  }) => {
    await mount(page, { defaultValue: ['mine'] })
    const look = (name: string) =>
      page.locator('.mc-pill', { hasText: name }).evaluate((el) => {
        const s = getComputedStyle(el)
        const check = getComputedStyle(el.querySelector('.mc-pill-check')!)
        return [s.backgroundColor, s.borderTopColor, check.opacity]
      })
    const pressed = await look('Mine')
    expect(pressed).not.toEqual(await look('Late'))
    await expect.poll(async () => (await look('Mine'))[2]).toBe('1')
    expect((await look('Late'))[2]).toBe('0')
    await page.getByText('Mine').hover()
    expect((await look('Mine'))[0]).toBe(pressed[0])
  })

  test('the check blurs in, only fades under reduced motion, and lands at once after a key', async ({
    page,
  }) => {
    await mount(page)
    const check = page
      .locator('.mc-pill', { hasText: 'Late' })
      .locator('.mc-pill-check')
    await stops(page, async () => {
      // Stopping motion moves the rest pose, so that lands first.
      await landed(page)
      const undo = await slow(page, '.mc-pill')
      await page.getByText('Late').click()
      await expectFadeOnly(check)
      await undo()
      await page.getByText('Late').click()
    })
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    await pill(page, 'Late').focus()
    await page.keyboard.press('Space')
    await expectInstant(check)
  })

  test('a pressed pill says it is checked in words, and an unpressed one does not', async ({
    page,
  }) => {
    await mount(page, { defaultValue: ['mine'] })
    await expectSaidInWords(pill(page, 'Mine'), ['Mine', 'checked'])
    await expect(
      expectSaidInWords(pill(page, 'Late'), 'checked'),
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
      const ring = await page
        .locator('.mc-pill', { hasText: 'Mine' })
        .evaluate((el) => {
          const s = getComputedStyle(el)
          return [s.outlineStyle, s.outlineWidth]
        })
      expect(ring, scheme).toEqual(['solid', '2px'])
    }
  })

  test('axe passes with none, some and all pressed, and one disabled, in light and dark', async ({
    page,
  }) => {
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
  })
})

test.describe('every look', () => {
  const options = [
    { value: 'day', label: 'Day', description: 'Each day.' },
    { value: 'week', label: 'Week', description: 'Each week.' },
    { value: 'month', label: 'Month', description: 'Each month.' },
  ]
  /** Mounts one Choice of `look` in a form, its commits logged. */
  const mount = (page: Page, props: object) =>
    page.evaluate(
      ({ options, props }) => {
        const { ui, h, mount } = window.harness
        const calls: unknown[][] = (window.calls = [])
        return mount(
          h(
            'form',
            null,
            h(ui.Choice, {
              label: 'Span',
              name: 'span',
              options,
              onCommit: (v: string) => calls.push(['commit', v]),
              ...props,
            } as never),
            h('button', { type: 'submit' }, 'Send'),
          ),
        )
      },
      { options, props },
    )
  const submitted = (page: Page) =>
    page.evaluate(() => [...new FormData(document.querySelector('form')!)])

  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  for (const look of ['list', 'segments', 'cards'] as const)
    test(`${look}: one of moves by arrow keys, submits name=value, and commits on a click but not on arrows`, async ({
      page,
    }) => {
      await mount(page, { look, defaultValue: 'day' })
      expect(await submitted(page)).toEqual([['span', 'day']])
      await page.getByRole('radio', { name: 'Day' }).focus()
      await page.keyboard.press('ArrowDown')
      await expect(page.getByRole('radio', { name: 'Week' })).toBeChecked()
      expect(await submitted(page)).toEqual([['span', 'week']])
      expect(await page.evaluate(() => window.calls)).toEqual([])
      await page.getByText('Month', { exact: true }).click()
      expect(await page.evaluate(() => window.calls)).toEqual([
        ['commit', 'month'],
      ])
      expect(await submitted(page)).toEqual([['span', 'month']])
    })

  for (const look of ['list', 'cards', 'pills'] as const)
    test(`${look}: many of moves by Tab, toggles by Space and submits each name=value`, async ({
      page,
      browserName,
    }) => {
      await mount(page, {
        look,
        multiple: true,
        onCommit: undefined,
        defaultValue: ['day'],
      })
      await page.getByRole('checkbox', { name: 'Day' }).focus()
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
      await expect(page.getByRole('checkbox', { name: 'Week' })).toBeFocused()
      await page.keyboard.press('Space')
      expect(await submitted(page)).toEqual([
        ['span', 'day'],
        ['span', 'week'],
      ])
    })

  test('segments: the thumb slides under a pointer, and lands at once after a key', async ({
    page,
  }) => {
    await mount(page, { look: 'segments', defaultValue: 'day' })
    const thumb = page.locator('.mc-segments-thumb')
    const at = () => thumb.evaluate((el) => el.getBoundingClientRect().left)
    const width = await thumb.evaluate((el) => el.getBoundingClientRect().width)
    const start = await at()
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    await page.getByText('Week', { exact: true }).click()
    // Read as a duration, not a running transition: a slow runner can see it
    // end before it is read.
    expect(
      await thumb.evaluate((el) =>
        Math.max(
          ...getComputedStyle(el).transitionDuration.split(',').map(parseFloat),
        ),
      ),
      'the thumb transitions',
    ).toBeGreaterThan(0)
    await expect.poll(at).toBeCloseTo(start + width, 0)
    await page.getByRole('radio', { name: 'Week' }).focus()
    await page.keyboard.press('ArrowRight')
    await expectInstant(thumb)
    expect(await at()).toBeCloseTo(start + 2 * width, 0)
  })

  test('segments: equal widths, and none overflows at 375px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 })
    await mount(page, {
      look: 'segments',
      options: [
        { value: 'open', label: 'Open', count: 5 },
        { value: 'signed', label: 'Signed', count: 12 },
        { value: 'done', label: 'Done', count: 40 },
      ],
    })
    const boxes = await page
      .locator('.mc-segment')
      .evaluateAll((els) =>
        els.map((el) => [
          el.getBoundingClientRect().width,
          el.scrollWidth - el.clientWidth,
        ]),
      )
    for (const [width, over] of boxes) {
      expect(width).toBeCloseTo(boxes[0]![0]!, 0)
      expect(over).toBeLessThanOrEqual(0)
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375)
  })

  test('a long list shows its first seven and the checked, and Show more reveals the rest, focusing the first', async ({
    page,
  }) => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      value: `v${i}`,
      label: `Option ${i}`,
    }))
    await mount(page, {
      options: many,
      multiple: true,
      onCommit: undefined,
      defaultValue: ['v9'],
    })
    await expect(page.getByRole('checkbox')).toHaveCount(8)
    await page.getByRole('button', { name: 'Show 2 more' }).click()
    await expect(page.getByRole('checkbox')).toHaveCount(10)
    await expect(page.getByRole('checkbox', { name: 'Option 7' })).toBeFocused()
    await page.getByRole('button', { name: 'Show fewer' }).click()
    await expect(page.getByRole('checkbox')).toHaveCount(8)
  })

  test('required: a submit inside a Form shows the error on the group', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          ui.Form,
          { onSubmit: () => {} },
          h(ui.Choice, {
            label: 'Span',
            name: 'span',
            required: true,
            options: [
              { value: 'a', label: 'A' },
              { value: 'b', label: 'B' },
            ],
          }),
          h(
            ui.SubmitButton,
            { pendingLabel: 'Sending', doneLabel: 'Sent' },
            'Send',
          ),
        ),
      )
    })
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.locator('.mc-choice-group .mc-error')).toBeVisible()
    await expect(page.getByRole('radio', { name: 'A' })).toBeFocused()
    await page.getByText('B', { exact: true }).click()
    await expect(page.locator('.mc-choice-group .mc-error')).toHaveCount(0)
  })
})

export const typeChecks: ComponentProps<typeof Choice>[] = [
  {
    label: 'Plan',
    options: [
      {
        value: 'basic',
        // @ts-expect-error a label that is not a string.
        label: createElement('em', null, 'Basic'),
      },
    ],
  },
  // @ts-expect-error multiple on segments.
  { look: 'segments', label: 'Span', options: [], multiple: true },
  // @ts-expect-error a card without its description.
  { look: 'cards', label: 'V', options: [{ value: 'a', label: 'A' }] },
  {
    look: 'cards',
    label: 'V',
    // @ts-expect-error a tone the library does not have.
    options: [{ value: 'b', label: 'B', description: 'B.', tone: 'purple' }],
  },
  // @ts-expect-error an array without multiple.
  { label: 'V', options: [{ value: 'a', label: 'A' }], defaultValue: ['a'] },
  // @ts-expect-error onCommit with multiple.
  { label: 'V', options: [], multiple: true, onCommit: () => {} },
  { look: 'pills', label: 'V', options: [], defaultValue: [] },
]
