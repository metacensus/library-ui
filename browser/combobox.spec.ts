import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { expectFloats } from './rules/floats'
import { paste } from './paste'
import { compose, end, orders } from './ime'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  landed,
  release,
  stops,
} from './rules/motion'

type Mount = {
  /** Mounts it outside a Field, named by `aria-label`. */
  bare?: boolean
  sections?: boolean
  error?: string
  /** The id of the one item disabled. */
  off?: string
  /** Mounts the form in an open Dialog. */
  dialog?: boolean
  /** Mounts the form in an open Popover, opened from its trigger. */
  popover?: boolean
  props?: Record<string, unknown>
  /** Logs each typed text reported, `['type', text]`, to `window.calls`. */
  typed?: boolean
}

/** Mounts a Combobox over three topics in a form, its `onChange` logged to
 *  `window.calls` and each submit's `topic` pushed there too. */
const mount = (
  page: Page,
  { bare, sections, error, off, dialog, popover, props, typed }: Mount = {},
) =>
  page.evaluate(
    ({ bare, sections, error, off, dialog, popover, props, typed }) => {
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
        ...(typed && {
          onInputChange: (text: string) => calls.push(['type', text]),
        }),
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
            : popover
              ? h(ui.Popover, {
                  trigger: 'Filters',
                  children: form,
                })
              : form,
        ),
      )
    },
    { bare, sections, error, off, dialog, popover, props, typed },
  )

const box = (page: Page) => page.getByRole('combobox')
const list = (page: Page) => page.getByRole('listbox')
const option = (page: Page, name: string) =>
  page.getByRole('option', { name, exact: true })
const calls = (page: Page) => page.evaluate(() => window.calls)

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

test('the input labels the return key done, asks for no capitals or corrections, and a paste loses the spaces at its ends', async ({
  page,
}) => {
  await mount(page)
  await expect(box(page)).toHaveAttribute('enterkeyhint', 'done')
  await expect(box(page)).toHaveAttribute('autocapitalize', 'none')
  await expect(box(page)).toHaveAttribute('autocorrect', 'off')
  await expect(box(page)).toHaveJSProperty('spellcheck', false)
  await box(page).focus()
  await paste(box(page), '  Smith 2021 ')
  await expect(box(page)).toHaveValue('Smith 2021')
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

test('`openOn="focus"` keeps the list open when the page scrolls as the input takes focus', async ({
  page,
}) => {
  await mount(page, { props: { openOn: 'focus', value: null } })
  // The browser scrolls a focused input into view as it focuses it, and the
  // scroll event follows after the list has opened.
  await page.evaluate(() => {
    document.querySelector('main')!.style.paddingBottom = '3000px'
    document.querySelector('input')!.focus()
    scrollTo(0, 100)
  })
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => scrollY)).toBe(100)
  await expect(box(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('option')).toHaveCount(3)
})

test('a scroll after the list has settled closes it', async ({ page }) => {
  await mount(page, { props: { openOn: 'focus', value: null } })
  await page.evaluate(() => {
    document.querySelector('main')!.style.paddingBottom = '3000px'
  })
  await box(page).focus()
  await expect(box(page)).toHaveAttribute('aria-expanded', 'true')
  await page.waitForTimeout(300)
  await page.evaluate(() => scrollTo(0, 100))
  await expect(box(page)).toHaveAttribute('aria-expanded', 'false')
})

test('in a Popover, a click on the input opens the list with `openOn="focus"`, and it stays open', async ({
  page,
}) => {
  await mount(page, {
    popover: true,
    sections: true,
    props: { openOn: 'focus', value: null, placeholder: 'All topics' },
  })
  await page.evaluate(() => {
    document.querySelector('main')!.style.paddingBottom = '3000px'
  })
  await page.getByRole('button', { name: 'Filters' }).click()
  await box(page).click()
  await page.waitForTimeout(600)
  await expect(box(page)).toHaveAttribute('aria-expanded', 'true')
  await option(page, 'Dosing').click()
  expect(await calls(page)).toEqual([['change', 'dose', 'Dosing']])
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('in a Dialog, the list opens at the input: under it, its start edge on the input’s', async ({
  page,
}) => {
  await mount(page, { dialog: true })
  // The dialog grows in; measure once it and the list have landed.
  await landed(page)
  await box(page).focus()
  await page.keyboard.press('ArrowDown')
  const panel = page.locator('dialog .mc-popover')
  await expect(panel).toBeVisible()
  await landed(page)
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

for (const order of orders) {
  test(`a composition filters the list on its chosen word, not its fragments, the last input and compositionend in order ${order}`, async ({
    page,
  }) => {
    await mount(page, { typed: true })
    await box(page).focus()
    await compose(box(page), { steps: ['x', 'w'], process: false })
    await page.waitForTimeout(250)
    // The input shows the fragment; the list, filtered on nothing typed, all.
    await expect(box(page)).toHaveValue('w')
    await expect(list(page).getByRole('option')).toHaveCount(3)
    expect(await calls(page)).toEqual([])
    await end(box(page), 'War', order)
    await expect(box(page)).toHaveValue('War')
    await expect(list(page).getByRole('option')).toHaveText(['Warfarin'])
    await page.waitForTimeout(250)
    expect(await calls(page)).toEqual([['type', 'War']])
  })

  test(`a Latin word on a composing keyboard filters at each update, the last input and compositionend in order ${order}`, async ({
    page,
  }) => {
    await mount(page, { typed: true })
    await box(page).focus()
    // Each update is far enough from the next for its report to come between.
    await compose(box(page), {
      steps: ['d', 'do', 'dos'],
      gap: 300,
      process: false,
    })
    await expect(list(page).getByRole('option')).toHaveText(['Dosing'])
    await end(box(page), 'dos', order)
    await expect(box(page)).toHaveValue('dos')
    expect(await calls(page)).toEqual([
      ['type', 'd'],
      ['type', 'do'],
      ['type', 'dos'],
    ])
  })
}

test('a controlled inputValue that does not follow a fragment keeps the composition in the input', async ({
  page,
}) => {
  await mount(page, { props: { inputValue: '' } })
  await box(page).focus()
  await compose(box(page), { steps: ['x', 'w', 'wa'], gap: 40 })
  await page.waitForTimeout(250)
  await expect(box(page)).toHaveValue('wa')
})

test('with many picks, a composition reports its word, and the pick clears the text', async ({
  page,
}) => {
  await mount(page, { typed: true, props: { multiple: true } })
  await box(page).focus()
  await compose(box(page), { steps: ['x', 'w'] })
  await end(box(page), 'War', 'input-then-end')
  await option(page, 'Warfarin').click()
  await expect(box(page)).toHaveValue('')
  const typed = (await calls(page)).filter(([what]) => what === 'type')
  expect(typed).toEqual([
    ['type', 'War'],
    ['type', ''],
  ])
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

test(
  'axe passes closed, open with an active option, and with an error, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const error of [undefined, 'Pick a topic.']) {
      await mount(page, { sections: true, error })
      await schemes(page, async () => {
        await page.keyboard.press('Escape')
        await box(page).focus()
        await landed(page)
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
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
  },
)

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

test.describe('multiple', () => {
  const chips = (page: Page) =>
    page.locator('.mc-combobox-chip:not([data-exiting])')
  const pick = async (page: Page, typed: string, name: string) => {
    await box(page).pressSequentially(typed)
    await option(page, name).click()
  }

  test('each pick is a chip before the input; the text clears, the list stays closed, focus stays in the input, and the pick leaves the list', async ({
    page,
  }) => {
    await mount(page, { props: { multiple: true } })
    await pick(page, 'd', 'Dosing')
    await expect(chips(page)).toHaveText(['Dosing'])
    await expect(box(page)).toHaveValue('')
    await expect(box(page)).toHaveAttribute('aria-expanded', 'false')
    await expect(box(page)).toBeFocused()
    await box(page).pressSequentially('o')
    await expect(page.getByRole('option')).toHaveText(['École cohorts'])
    await option(page, 'École cohorts').click()
    await expect(chips(page)).toHaveText(['Dosing', 'École cohorts'])
    await expect(box(page)).toBeFocused()
    expect(await calls(page)).toEqual([
      ['change', ['dose'], undefined],
      ['change', ['dose', 'ecole'], undefined],
    ])
    await page.getByRole('button', { name: 'Save' }).click()
    expect((await calls(page)).at(-1)).toEqual(['submit', 'dose'])
  })

  test('Backspace in the empty input removes the last pick and says so; a chip’s remove takes its pick and returns focus to the input', async ({
    page,
  }) => {
    await mount(page, { props: { multiple: true } })
    await pick(page, 'd', 'Dosing')
    await pick(page, 'w', 'Warfarin')
    await page.keyboard.press('Backspace')
    await expect(chips(page)).toHaveText(['Dosing'])
    await expect(page.locator('.mc-combobox-many [aria-live]')).toHaveText(
      'Removed Warfarin',
    )
    await expect(box(page)).toBeFocused()
    await page.getByRole('button', { name: 'Remove Dosing' }).click()
    await expect(chips(page)).toHaveCount(0)
    await expect(box(page)).toBeFocused()
    expect((await calls(page)).at(-1)).toEqual(['change', [], undefined])
  })

  test('a held Backspace that empties the input, or one inside a composition, removes no pick', async ({
    page,
  }) => {
    await mount(page, { props: { multiple: true } })
    await pick(page, 'd', 'Dosing')
    await box(page).pressSequentially('wa')
    await page.keyboard.down('Backspace')
    for (let i = 0; i < 3; i++) await page.keyboard.down('Backspace')
    await page.keyboard.up('Backspace')
    await expect(box(page)).toHaveValue('')
    await expect(chips(page)).toHaveText(['Dosing'])
    await box(page).dispatchEvent('keydown', {
      key: 'Backspace',
      isComposing: true,
    })
    await expect(chips(page)).toHaveText(['Dosing'])
    await page.keyboard.press('Backspace')
    await expect(chips(page)).toHaveCount(0)
  })

  test('a press anywhere in the box but a remove focuses the input; disabled, the box fades under a not-allowed cursor', async ({
    page,
  }) => {
    await mount(page, { props: { multiple: true, defaultValue: ['dose'] } })
    const field = page.locator('.mc-combobox-many')
    const { width, height } = (await field.boundingBox())!
    for (const at of [
      { x: width - 3, y: height / 2 },
      { x: 3, y: 2 },
    ]) {
      await page.getByRole('button', { name: 'Save' }).focus()
      await field.click({ position: at })
      await expect(box(page)).toBeFocused()
    }
    await page.getByRole('button', { name: 'Save' }).focus()
    await chips(page).click({ position: { x: 4, y: 4 } })
    await expect(box(page)).toBeFocused()
    await expect(chips(page)).toHaveText(['Dosing'])
    expect(await field.evaluate((el) => getComputedStyle(el).cursor)).toBe(
      'text',
    )

    await mount(page, {
      props: { multiple: true, defaultValue: ['dose'], disabled: true },
    })
    expect(await field.evaluate((el) => getComputedStyle(el).opacity)).toBe(
      '0.5',
    )
    for (const part of [field, box(page), chips(page)])
      expect(await part.evaluate((el) => getComputedStyle(el).cursor)).toBe(
        'not-allowed',
      )
    await field.click({ position: { x: 3, y: 2 }, force: true })
    await expect(box(page)).not.toBeFocused()
  })

  test('a chip grows in and fades out, only fading under reduced motion, and lands at once after a key', async ({
    page,
  }) => {
    await mount(page, { props: { multiple: true } })
    const chip = page.locator('.mc-combobox-chip').first()
    await stops(page, async () => {
      await hold(page)
      await pick(page, 'd', 'Dosing')
      await expectFadeOnly(chip)
      await release(page)
      await landed(page)
      await hold(page)
      await page.getByRole('button', { name: 'Remove Dosing' }).click()
      await expectFadeOnly(page.locator('.mc-combobox-chip[data-exiting]'))
      await release(page)
      await landed(page)
    })
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    await box(page).pressSequentially('d')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(chips(page)).toHaveText(['Dosing'])
    await expectInstant(chip)
  })
})

test('while matches load, the list says Searching by a spinner in place of the empty label, faded in only past `--mc-delay-wait`', async ({
  page,
}) => {
  await mount(page, { props: { loading: true } })
  await box(page).pressSequentially('zz')
  const row = page.locator('.mc-combobox-empty')
  await expect(row).toHaveText('Searching')
  await expect(row.locator('.mc-combobox-spin')).toBeVisible()
  await expect(page.getByText('No matches')).toHaveCount(0)
  // Unseen through the whole delay, so a quicker load never shows it, after
  // a key too: the wait is no motion; then it fades in.
  const at = (ms: number) =>
    row.evaluate((p, ms) => {
      const [appear] = p.getAnimations()
      appear!.pause()
      appear!.currentTime = ms
      return {
        delay: appear!.effect!.getComputedTiming().delay,
        opacity: getComputedStyle(p).opacity,
      }
    }, ms)
  expect(await at(0)).toEqual({ delay: 300, opacity: '0' })
  expect((await at(299)).opacity).toBe('0')
  expect((await at(5000)).opacity).toBe('1')
  await page.keyboard.press('Escape')
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await box(page).fill('')
  await box(page).pressSequentially('zz')
  expect(await at(299)).toEqual({ delay: 300, opacity: '0' })
})

test('while matches load over options still listed, the list is busy, its options dim past `--mc-delay-wait`, and Searching shows under them', async ({
  page,
}) => {
  await mount(page, { props: { loading: true, filter: false } })
  await box(page).pressSequentially('d')
  await expect(list(page)).toHaveAttribute('aria-busy', 'true')
  await expect(option(page, 'Dosing')).toBeVisible()
  const row = page.locator('.mc-combobox-searching')
  await expect(row).toHaveText('Searching')
  // It sits under the list, in the panel, and never inside the listbox.
  await expect(list(page).locator('.mc-combobox-searching')).toHaveCount(0)
  const [listed, under] = [
    await list(page).boundingBox(),
    await row.boundingBox(),
  ]
  expect(under!.y).toBeGreaterThanOrEqual(listed!.y + listed!.height - 1)
  // Each option holds at full ink through the delay, then dims.
  const at = (ms: number) =>
    option(page, 'Dosing').evaluate((el, ms) => {
      const dim = el
        .getAnimations()
        .find((a) => (a as CSSAnimation).animationName === 'mc-dim')!
      dim.pause()
      dim.currentTime = ms
      return getComputedStyle(el).opacity
    }, ms)
  expect(await at(299)).toBe('1')
  expect(await at(5000)).toBe('0.6')

  await mount(page, { props: { filter: false } })
  await box(page).pressSequentially('d')
  await expect(option(page, 'Dosing')).toBeVisible()
  await expect(list(page)).not.toHaveAttribute('aria-busy')
  await expect(page.locator('.mc-combobox-searching')).toHaveCount(0)
  expect(
    await option(page, 'Dosing').evaluate((el) => getComputedStyle(el).opacity),
  ).toBe('1')
})

test('a failed fetch is said under the input where the error goes, in an alert, its retry beside it the next Tab stop', async ({
  page,
  browserName,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    return mount(
      h(
        'main',
        null,
        h(ui.Field, {
          children: [
            h(ui.Label, { key: 'label' }, 'Topic'),
            h(ui.Combobox<{ id: string }>, {
              key: 'control',
              items: [],
              itemKey: (t) => t.id,
              itemLabel: (t) => t.id,
              loadError: 'The topics did not load.',
              onRetry: () => calls.push(['retry']),
            }),
          ],
        }),
      ),
    )
  })
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('The topics did not load.')
  const under = await page.evaluate(
    () =>
      document.querySelector('.mc-combobox-alert')!.getBoundingClientRect()
        .top >=
      document.querySelector('[role="combobox"]')!.getBoundingClientRect()
        .bottom,
  )
  expect(under).toBe(true)
  await box(page).focus()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeFocused()
  await page.keyboard.press('Enter')
  expect(await calls(page)).toEqual([['retry']])
})

test('each option sets the run matching the typed text at 600, accents and case aside, and keeps its name', async ({
  page,
}) => {
  await mount(page)
  await box(page).pressSequentially('COLE')
  const ecole = option(page, 'École cohorts')
  await expect(ecole).toBeVisible()
  const match = ecole.locator('.mc-combobox-match')
  await expect(match).toHaveText('cole')
  expect(await match.evaluate((el) => getComputedStyle(el).fontWeight)).toBe(
    '600',
  )
})
