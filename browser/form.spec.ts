import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Mounts the form kit in one form between two stops, the Email field
 *  invalid. */
test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    // A Field's children are a required prop, so each is keyed.
    const field = (
      label: string,
      control: ReturnType<typeof h>,
      error?: string,
    ) =>
      h(ui.Field, {
        error,
        children: [h(ui.Label, { key: 'label' }, label), control],
      })
    mount(
      h(
        'main',
        null,
        h('h1', null, 'Form'),
        h('a', { href: '#' }, 'Before'),
        h(
          'form',
          null,
          field('Name', h(ui.Input, { key: 'control' })),
          field('Notes', h(ui.Textarea, { key: 'control' })),
          field(
            'Country',
            h(
              ui.Select,
              { key: 'control' },
              ...['Canada', 'France', 'Japan'].map((c) => h('option', null, c)),
            ),
          ),
          h(ui.Checkbox, { label: 'Subscribe' }),
          h(ui.RadioGroup, {
            legend: 'Plan',
            name: 'plan',
            defaultValue: 'plus',
            options: [
              { value: 'basic', label: 'Basic' },
              { value: 'plus', label: 'Plus' },
              { value: 'pro', label: 'Pro' },
            ],
          }),
          field(
            'Email',
            h(ui.Input, { key: 'control', type: 'email' }),
            'Enter an email',
          ),
        ),
        h('a', { href: '#' }, 'After'),
      ),
    )
  })
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth]
  })

test('each control is named by its label, and only the invalid one is described by its error', async ({
  page,
}) => {
  const email = page.getByLabel('Email')
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await expect(email).toHaveAccessibleDescription('Enter an email')
  for (const name of ['Name', 'Notes', 'Country', 'Subscribe']) {
    const control = page.getByLabel(name)
    await expect(control, name).not.toHaveAttribute('aria-invalid')
    await expect(control, name).toHaveAccessibleDescription('')
  }
  await expect(page.getByRole('group', { name: 'Plan' })).not.toHaveAttribute(
    'aria-describedby',
  )
})

test('Tab runs the controls in order, the checked radio the group’s one stop, each with a ring', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to checkboxes, radios and links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const [name, own] of [
    ['Name', true],
    ['Notes', true],
    ['Country', true],
    ['Subscribe', false],
    ['Plus', false],
    ['Email', true],
  ] as const) {
    await page.keyboard.press(tab)
    await expect(page.getByLabel(name, { exact: true })).toBeFocused()
    const [style, width] = await ring(page)
    if (own) expect([style, width], name).toEqual(['solid', '2px'])
    else expect(style, name).not.toBe('none')
  }
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('typing fills the text controls, a letter picks an option, and Space toggles the checkbox', async ({
  page,
}) => {
  await page.getByLabel('Name').focus()
  await page.keyboard.type('Ada')
  await expect(page.getByLabel('Name')).toHaveValue('Ada')
  await page.getByLabel('Notes').focus()
  await page.keyboard.type('A note')
  await expect(page.getByLabel('Notes')).toHaveValue('A note')
  await page.getByLabel('Country').focus()
  await page.keyboard.press('j')
  await expect(page.getByLabel('Country')).toHaveValue('Japan')
  const subscribe = page.getByLabel('Subscribe')
  await subscribe.focus()
  await page.keyboard.press(' ')
  await expect(subscribe).toBeChecked()
  await page.keyboard.press(' ')
  await expect(subscribe).not.toBeChecked()
})

test('an arrow key moves the radio’s ring with its focus', async ({
  page,
  browserName,
}) => {
  await page.getByLabel('Plus').focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByLabel('Pro')).toBeFocused()
  // Safari's own arrow keys move focus between radios without :focus-visible (#151).
  if (browserName !== 'webkit') expect((await ring(page))[0]).not.toBe('none')
})

test('the form, its error shown, has no accessibility violations in light and dark', async ({
  page,
}) => {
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
