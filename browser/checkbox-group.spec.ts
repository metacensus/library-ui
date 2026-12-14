import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { CheckboxGroup } from '@metacensus/library-ui'
import {
  expectChoiceAxe,
  expectChoiceOnFirstLine,
  expectDrawnChoice,
  type ChoiceHarness,
} from './rules/choice'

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
            h(ui.CheckboxGroup, {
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
    renderToString(createElement(CheckboxGroup, { ...plan, name: undefined })),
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
      h(ui.CheckboxGroup, {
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
          h(ui.Field, { error, children: h(ui.CheckboxGroup, plan) }),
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
