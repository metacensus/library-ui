import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { landed } from './rules/motion'

type Mount = {
  /** Mounts it outside a Field, named by `aria-label`. */
  bare?: boolean
  sections?: boolean
  error?: string
  /** The id of the one item disabled. */
  off?: string
  /** Mounts the form in an open Dialog. */
  dialog?: boolean
  props?: Record<string, unknown>
}

/** Mounts a Combobox over three topics in a form, its `onChange` logged to
 *  `window.calls` and each submit's `topic` pushed there too. */
const mount = (
  page: Page,
  { bare, sections, error, off, dialog, props }: Mount = {},
) =>
  page.evaluate(
    ({ bare, sections, error, off, dialog, props }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      const topics = [
        { id: 'dose', title: 'Dosing' },
        { id: 'ecole', title: 'École cohorts' },
        { id: 'warfarin', title: 'Warfarin' },
      ]
      const combobox = h(ui.Combobox<{ id: string; title: string }>, {
        key: 'control',
        ...(sections
          ? {
              sections: [
                { title: 'Methods', items: topics.slice(0, 2) },
                { title: 'Drugs', items: topics.slice(2) },
              ],
            }
          : { items: topics }),
        itemKey: (t) => t.id,
        itemLabel: (t) => t.title,
        itemDisabled: (t) => t.id === off,
        name: 'topic',
        onChange: (key: string | null, item?: { title: string }) =>
          calls.push(['change', key, item?.title]),
        ...(bare && { 'aria-label': 'Topic' }),
        ...props,
      })
      const form = h(
        'form',
        {
          onSubmit: (e: SubmitEvent) => {
            e.preventDefault()
            const data = new FormData(e.target as HTMLFormElement)
            calls.push(['submit', data.get('topic')])
          },
        },
        bare
          ? combobox
          : h(ui.Field, {
              description: 'What they will review.',
              error,
              children: [h(ui.Label, { key: 'label' }, 'Topic'), combobox],
            }),
        h(ui.Button, { type: 'submit' }, 'Save'),
      )
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Combobox'),
          dialog
            ? h(ui.Dialog, {
                open: true,
                title: 'Edit',
                onClose: () => calls.push(['close']),
                children: form,
              })
            : form,
        ),
      )
    },
    { bare, sections, error, off, dialog, props },
  )

const box = (page: Page) => page.getByRole('combobox')
const list = (page: Page) => page.getByRole('listbox')
const option = (page: Page, name: string) =>
  page.getByRole('option', { name, exact: true })
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('inside a Field, the input is a collapsed combobox named by its Label, described by its description and its error', async ({
  page,
}) => {
  await mount(page, { error: 'Pick a topic.' })
  await expect(box(page)).toHaveAccessibleName('Topic')
  await expect(box(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(box(page)).toHaveAttribute('aria-autocomplete', 'list')
  await expect(box(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(box(page)).toHaveAccessibleDescription(
    'What they will review. Pick a topic.',
  )
  await box(page).pressSequentially('w')
  await expect(list(page)).toHaveAccessibleName('Suggestions Topic')
  await expect(box(page)).toHaveAttribute(
    'aria-controls',
    (await list(page).getAttribute('id'))!,
  )
})

test('outside a Field, aria-label names it', async ({ page }) => {
  await mount(page, { bare: true })
  await expect(box(page)).toHaveAccessibleName('Topic')
  await expect(page.locator('label')).toHaveCount(0)
})

test('typing filters, case- and accent-insensitive, and opens the list; ↓ moves the active option and Enter picks it', async ({
  page,
}) => {
  await mount(page)
  await box(page).pressSequentially('eco')
  await expect(box(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('option')).toHaveText(['École cohorts'])
  await page.keyboard.press('ArrowDown')
  await expect(box(page)).toHaveAttribute(
    'aria-activedescendant',
    (await option(page, 'École cohorts').getAttribute('id'))!,
  )
  await expect(box(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(box(page)).toHaveValue('École cohorts')
  await expect(box(page)).toHaveAttribute('aria-expanded', 'false')
  expect(await calls(page)).toEqual([['change', 'ecole', 'École cohorts']])
})

test('↓ opens the whole list, and the picked option is selected and checked', async ({
  page,
}) => {
  await mount(page, { props: { defaultValue: 'dose' } })
  await box(page).focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('option')).toHaveCount(3)
  await expect(option(page, 'Dosing')).toHaveAttribute('aria-selected', 'true')
  await expect(option(page, 'Dosing').locator('svg')).toBeVisible()
  await expect(option(page, 'Warfarin')).not.toHaveAttribute(
    'aria-selected',
    'true',
  )
})

test('Escape closes the list and restores the picked option’s text', async ({
  page,
}) => {
  await mount(page, { props: { defaultValue: 'dose' } })
  await box(page).focus()
  await page.keyboard.press('ControlOrMeta+a')
  await box(page).pressSequentially('war')
  await expect(list(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list(page)).toHaveCount(0)
  await expect(box(page)).toHaveValue('Dosing')
  expect(await calls(page)).toEqual([])
})

test('Tab leaves, picking only the active option', async ({ page }) => {
  await mount(page)
  await box(page).pressSequentially('war')
  await page.keyboard.press('Tab')
  await expect(box(page)).not.toBeFocused()
  expect(await calls(page)).toEqual([])
  await box(page).pressSequentially('war')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Tab')
  expect(await calls(page)).toEqual([['change', 'warfarin', 'Warfarin']])
})

test('a click picks, and the form submits the picked key under `name`', async ({
  page,
}) => {
  await mount(page)
  await box(page).pressSequentially('d')
  await option(page, 'Dosing').click()
  await expect(box(page)).toHaveValue('Dosing')
  await page.getByRole('button', { name: 'Save' }).click()
  expect(await calls(page)).toEqual([
    ['change', 'dose', 'Dosing'],
    ['submit', 'dose'],
  ])
})

test('a section is a group named by its title', async ({ page }) => {
  await mount(page, { sections: true })
  await box(page).focus()
  await page.keyboard.press('ArrowDown')
  await expect(
    page.getByRole('group', { name: 'Drugs' }).getByRole('option'),
  ).toHaveText(['Warfarin'])
})

test('nothing matching shows `emptyLabel`', async ({ page }) => {
  await mount(page, { props: { emptyLabel: 'No topic matches' } })
  await box(page).pressSequentially('zz')
  await expect(list(page)).toHaveText('No topic matches')
  await expect(page.locator('.mc-combobox-option')).toHaveCount(0)
})

test('with `filter={false}`, every item shows whatever is typed', async ({
  page,
}) => {
  await mount(page, { props: { filter: false } })
  await box(page).pressSequentially('zz')
  await expect(page.getByRole('option')).toHaveCount(3)
})

test('`openOn="focus"` opens the list as the input takes focus', async ({
  page,
}) => {
  await mount(page, { props: { openOn: 'focus' } })
  await box(page).focus()
  await expect(page.getByRole('option')).toHaveCount(3)
})

test('a disabled item cannot be picked, and a disabled Combobox cannot be typed in', async ({
  page,
}) => {
  await mount(page, { off: 'dose' })
  await box(page).pressSequentially('d')
  await expect(option(page, 'Dosing')).toHaveAttribute('aria-disabled', 'true')
  await mount(page, { props: { disabled: true } })
  await expect(box(page)).toBeDisabled()
})

test('in a Dialog, the list paints inside it, above the page; a click picks, and Escape closes the list and not the Dialog', async ({
  page,
}) => {
  await mount(page, { dialog: true })
  await box(page).pressSequentially('w')
  await expect(page.locator('dialog .mc-popover')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list(page)).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: 'Edit' })).toBeVisible()
  await box(page).pressSequentially('d')
  await option(page, 'Dosing').click()
  expect(await calls(page)).toEqual([['change', 'dose', 'Dosing']])
})

test('in a Dialog, the list opens at the input: under it, its start edge on the input’s', async ({
  page,
}) => {
  await mount(page, { dialog: true })
  await box(page).focus()
  await page.keyboard.press('ArrowDown')
  const panel = page.locator('dialog .mc-popover')
  await expect(panel).toBeVisible()
  const [input, float] = await Promise.all([
    box(page).boundingBox(),
    panel.boundingBox(),
  ])
  expect(Math.round(float!.x)).toBe(Math.round(input!.x))
  expect(float!.y).toBeGreaterThanOrEqual(input!.y + input!.height)
  expect(float!.y).toBeLessThan(input!.y + input!.height + 16)
})

test('an Escape that ends an IME composition is not prevented, and the list stays open with the typed text', async ({
  page,
}) => {
  await mount(page, { dialog: true })
  await box(page).pressSequentially('w')
  await expect(list(page)).toBeVisible()
  const prevented = await box(page).evaluate((input) => {
    const key = new KeyboardEvent('keydown', {
      key: 'Escape',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    })
    input.dispatchEvent(key)
    return key.defaultPrevented
  })
  expect(prevented).toBe(false)
  await expect(list(page)).toBeVisible()
  await expect(box(page)).toHaveValue('w')
})

/** Sets each scheme on the page and runs `check` in it. */
const schemes = async (page: Page, check: () => Promise<void>) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    await check()
  }
}

test('axe passes closed, open with an active option, and with an error, in light and dark', async ({
  page,
}) => {
  for (const error of [undefined, 'Pick a topic.']) {
    await mount(page, { sections: true, error })
    await schemes(page, async () => {
      await page.keyboard.press('Escape')
      await box(page).focus()
      await landed(page)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await expect(box(page)).toHaveAttribute('aria-activedescendant', /.+/)
      await landed(page)
      // Open, React Aria hides all but the input and the list, which sits in
      // its portal at the end of the body, so this run reads those two; the
      // closed run reads the page.
      const { violations } = await new AxeBuilder({ page })
        .include('.mc-combobox')
        .include('.mc-combobox-panel')
        .analyze()
      expect(violations).toEqual([])
    })
  }
})

for (const scheme of ['light', 'dark'] as const)
  test(`its panel floats on the float tokens, as wide as the input, in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await box(page).focus()
    await page.keyboard.press('ArrowDown')
    const panel = page.locator('.mc-popover')
    await expect(panel).toBeVisible()
    await landed(page)
    await expectFloats(panel, scheme)
    const [input, float] = await Promise.all([
      box(page).boundingBox(),
      panel.boundingBox(),
    ])
    expect(Math.round(float!.width)).toBe(Math.round(input!.width))
  })
