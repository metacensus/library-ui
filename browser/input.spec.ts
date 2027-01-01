import type { Locator } from '@playwright/test'
import { expect, test, type Page } from './shared'
import { paste } from './paste'

/** Mounts one control of `kind` with `props`, in a Field labelled "Box". */
const mount = (page: Page, kind: 'Input' | 'Textarea', props: object = {}) =>
  page.evaluate(
    ([kind, props]) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Typing'),
          h(ui.Field, {
            children: [
              h(ui.Label, { key: 'label' }, 'Box'),
              h(ui[kind] as unknown as string, {
                key: 'control',
                ...(props as object),
              }),
            ],
          }),
          h('button', null, 'Elsewhere'),
        ),
      )
    },
    [kind, props] as const,
  )

const box = (page: Page) => page.getByLabel('Box')
const notice = (page: Page) => page.locator('.mc-field-cut')
const live = (page: Page) => page.locator('.mc-field > [aria-live="polite"]')

const PASTED = '  Smith 2021 '

for (const type of ['text', 'search', 'email', 'url', 'tel', undefined]) {
  test(`a ${type ?? 'typeless'} Input trims a paste`, async ({ page }) => {
    await mount(page, 'Input', { type })
    await box(page).focus()
    await paste(box(page), PASTED)
    await expect(box(page)).toHaveValue('Smith 2021')
  })
}

/** Whether the library takes a paste over, which it does by preventing the
 *  browser's own insertion; a paste it leaves alone is the browser's. */
const taken = (field: Locator, text: string) =>
  field.evaluate((el, text) => {
    const data = new DataTransfer()
    data.setData('text', text)
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(event, 'clipboardData', { value: data })
    el.dispatchEvent(event)
    return event.defaultPrevented
  }, text)

test('a password Input and a Textarea leave a paste to the browser', async ({
  page,
}) => {
  await mount(page, 'Input', { type: 'password' })
  await box(page).focus()
  expect(await taken(box(page), PASTED)).toBe(false)
  await mount(page, 'Textarea')
  await box(page).focus()
  expect(await taken(box(page), PASTED)).toBe(false)
  await mount(page, 'Input', { type: 'email' })
  expect(await taken(box(page), PASTED)).toBe(true)
})

test('a caller that handles the paste gets no trim and no notice', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.Field, {
        children: [
          h(ui.Label, { key: 'label' }, 'Box'),
          h(ui.Input, {
            key: 'control',
            maxLength: 2,
            onPaste: (e: { preventDefault: () => void }) => e.preventDefault(),
          }),
        ],
      }),
    )
  })
  await box(page).focus()
  await paste(box(page), '  ABCDEF ')
  await expect(box(page)).toHaveValue('')
  await expect(notice(page)).toHaveCount(0)
})

const HINTS: [string | undefined, Record<string, string | null>][] = [
  [undefined, { autocapitalize: null, inputmode: null, enterkeyhint: null }],
  ['email', { autocapitalize: 'none', autocorrect: 'off', inputmode: 'email' }],
  ['url', { autocapitalize: 'none', autocorrect: 'off', inputmode: 'url' }],
  ['tel', { autocapitalize: 'none', autocorrect: 'off', inputmode: 'tel' }],
  [
    'search',
    {
      autocapitalize: 'none',
      autocorrect: 'off',
      inputmode: 'search',
      enterkeyhint: 'search',
    },
  ],
  ['password', { autocapitalize: 'none', autocorrect: 'off' }],
]

for (const [type, attributes] of HINTS) {
  test(`a ${type ?? 'typeless'} Input derives its keyboard hints`, async ({
    page,
  }) => {
    await mount(page, 'Input', { type })
    for (const [name, value] of Object.entries(attributes))
      if (value === null) await expect(box(page)).not.toHaveAttribute(name)
      else await expect(box(page)).toHaveAttribute(name, value)
    if (type && type !== 'text')
      await expect(box(page)).toHaveJSProperty('spellcheck', false)
  })
}

test('a Textarea holds prose: capitals, corrections, spelling and an Enter key', async ({
  page,
}) => {
  await mount(page, 'Textarea')
  await expect(box(page)).toHaveAttribute('autocapitalize', 'sentences')
  await expect(box(page)).toHaveAttribute('autocorrect', 'on')
  await expect(box(page)).toHaveAttribute('enterkeyhint', 'enter')
  await expect(box(page)).toHaveJSProperty('spellcheck', true)
})

test("a caller's own attributes win over the derived ones", async ({
  page,
}) => {
  await mount(page, 'Input', {
    type: 'email',
    autoCapitalize: 'words',
    inputMode: 'text',
    spellCheck: true,
  })
  await expect(box(page)).toHaveAttribute('autocapitalize', 'words')
  await expect(box(page)).toHaveAttribute('inputmode', 'text')
  await expect(box(page)).toHaveJSProperty('spellcheck', true)
  await mount(page, 'Textarea', {
    autoCapitalize: 'none',
    enterKeyHint: 'send',
  })
  await expect(box(page)).toHaveAttribute('autocapitalize', 'none')
  await expect(box(page)).toHaveAttribute('enterkeyhint', 'send')
})

for (const kind of ['Input', 'Textarea'] as const) {
  test(`a paste ${kind} cuts says so, in the hint row and a live span, until focus leaves`, async ({
    page,
  }) => {
    await mount(page, kind, { maxLength: 8 })
    await expect(live(page)).toHaveText('')
    await box(page).focus()
    await paste(box(page), 'ABCDEFGHIJ')
    await expect(notice(page)).toHaveText('Paste cut to 8 characters')
    await expect(live(page)).toHaveText('Paste cut to 8 characters')
    await page.getByRole('button', { name: 'Elsewhere' }).focus()
    await expect(notice(page)).toHaveCount(0)
    await expect(live(page)).toHaveText('')
  })

  test(`a paste that fits ${kind}'s maxLength says nothing, and a key clears a notice`, async ({
    page,
  }) => {
    await mount(page, kind, { maxLength: 8 })
    await box(page).focus()
    await paste(box(page), 'ABC')
    await expect(notice(page)).toHaveCount(0)
    await paste(box(page), 'ABCDEFGHIJ')
    await expect(notice(page)).toHaveCount(1)
    await page.keyboard.press('Control+c')
    await expect(notice(page)).toHaveCount(1)
    await page.keyboard.press('a')
    await expect(notice(page)).toHaveCount(0)
  })
}

test('an Input counts a trimmed paste against its room', async ({ page }) => {
  await mount(page, 'Input', { maxLength: 8 })
  await box(page).focus()
  await paste(box(page), '   ABCDEFGH   ')
  await expect(box(page)).toHaveValue('ABCDEFGH')
  await expect(notice(page)).toHaveCount(0)
})

test('a Textarea counts a CRLF newline as the one character it stores', async ({
  page,
}) => {
  await mount(page, 'Textarea', { maxLength: 8 })
  await box(page).focus()
  await paste(box(page), 'ABC\r\nDEFG')
  await expect(notice(page)).toHaveCount(0)
})
