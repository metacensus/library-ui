import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectChoiceOnFirstLine, expectDrawnChoice } from './rules/choice'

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
    return mount(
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
            label: 'Plan',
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
  for (const name of [
    'Name',
    'Notes',
    'Country',
    'Subscribe',
    'Basic',
    'Plus',
    'Pro',
  ]) {
    const control = page.getByLabel(name, { exact: true })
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
    ['Subscribe', true],
    ['Plus', true],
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

test('an arrow key moves the radio’s ring with its focus', async ({ page }) => {
  await page.getByLabel('Plus').focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByLabel('Pro')).toBeFocused()
  expect(await ring(page)).toEqual(['solid', '2px'])
})

for (const scheme of ['light', 'dark'] as const) {
  test(`the checkbox and radios are drawn in ${scheme}: checked, indeterminate, invalid and not`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    const box = page.getByLabel('Subscribe')
    await expectDrawnChoice(box, 'unchecked', scheme)
    await box.check()
    await expectDrawnChoice(box, 'checked', scheme)
    await box.evaluate((el: HTMLInputElement) => {
      el.checked = false
      el.indeterminate = true
    })
    await expectDrawnChoice(box, 'indeterminate', scheme)
    await box.evaluate((el: HTMLInputElement) => {
      el.indeterminate = false
      el.setAttribute('aria-invalid', 'true')
    })
    await expectDrawnChoice(box, 'invalid', scheme)
    await expectDrawnChoice(page.getByLabel('Plus'), 'checked', scheme)
    await expectDrawnChoice(
      page.getByLabel('Basic', { exact: true }),
      'unchecked',
      scheme,
    )
  })
}

test('each input sits on its label’s first line', async ({ page }) => {
  for (const name of ['Subscribe', 'Basic', 'Plus', 'Pro'])
    await expectChoiceOnFirstLine(page.getByLabel(name, { exact: true }))
})

test('each text control pads twice as much on its sides as above and below', async ({
  page,
}) => {
  // WebKit draws a select's padding natively, so the text controls hold it.
  for (const name of ['Name', 'Notes']) {
    const pad = await page.getByLabel(name, { exact: true }).evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.paddingBlockStart, s.paddingInlineStart, s.paddingInlineEnd]
    })
    expect(pad, name).toEqual(['8px', '16px', '16px'])
  }
})

const transitions = (page: Page) =>
  page
    .getByLabel('Subscribe')
    .evaluate((el) =>
      [getComputedStyle(el), getComputedStyle(el, '::before')].map(
        (s) => s.transitionDuration,
      ),
    )

test('the tick scales in, and under reduced motion, by the OS or by `still`, appears at once as the fill still fades', async ({
  page,
}) => {
  expect(await transitions(page)).toEqual(['0.12s, 0.12s', '0.12s'])
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await transitions(page)).toEqual(['0.12s, 0.12s', '0s'])
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await transitions(page)).toEqual(['0.12s, 0.12s', '0s'])
})

const appearance = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('input.mc-choice-input')].map(
      (el) => getComputedStyle(el).appearance,
    ),
  )

test('the inputs are the platform’s on paper', async ({ page }) => {
  expect(await appearance(page)).toEqual(Array(4).fill('none'))
  await page.emulateMedia({ media: 'print' })
  expect(await appearance(page)).toEqual(Array(4).fill('auto'))
  const picked = page.getByLabel('Plus')
  expect(await picked.evaluate((el) => getComputedStyle(el).boxShadow)).toBe(
    'none',
  )
})

test('the inputs are the platform’s in forced colours', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'forced colours is emulated in Chromium',
  )
  await page.emulateMedia({ forcedColors: 'active' })
  expect(await appearance(page)).toEqual(Array(4).fill('auto'))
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

test('a described Field names its control by its label and describes it by its hint, then its error', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const field = (error?: string) =>
      h(
        ui.Field,
        {
          description: 'We reply here.',
          error,
        } as never,
        h(ui.Label, null, 'Email address'),
        h(ui.Input, { type: 'email' }),
      )
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Form'),
        h('div', { id: 'plain' }, field()),
        h('div', { id: 'bad' }, field('Enter an email')),
      ),
    )
  })
  const plain = page.locator('#plain')
  const bad = page.locator('#bad')
  for (const [root, text] of [
    [plain, 'We reply here.'],
    [bad, 'We reply here. Enter an email'],
  ] as const) {
    const control = root.getByLabel('Email address')
    await expect(control).toHaveAccessibleName('Email address')
    await expect(control).toHaveAccessibleDescription(text)
    const label = (await root.locator('label').boundingBox())!
    const hint = (await root.locator('.mc-field-description').boundingBox())!
    const input = (await control.boundingBox())!
    expect(hint.y).toBeGreaterThanOrEqual(label.y + label.height - 1)
    expect(input.y).toBeGreaterThanOrEqual(hint.y + hint.height - 1)
  }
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

test('turning a Field’s description on and off keeps the control’s value and focus', async ({
  page,
}) => {
  const render = (description?: string) =>
    page.evaluate((description) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h(
            ui.Field,
            { description } as never,
            h(ui.Label, null, 'Name'),
            h(ui.Input),
          ),
        ),
      )
    }, description)
  await render()
  const name = page.getByLabel('Name')
  await name.focus()
  await page.keyboard.type('Ada')
  for (const description of ['Hint', undefined]) {
    await render(description)
    await expect(name).toBeFocused()
    await expect(name).toHaveValue('Ada')
  }
})

test('in `.mc-form` the Fields sit 1rem apart, more than a label sits from its control, and the actions row is last', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const field = (label: string) =>
      h(ui.Field, {
        children: [
          h(ui.Label, { key: 'label' }, label),
          h(ui.Input, { key: 'control' }),
        ],
      })
    return mount(
      h(
        'form',
        { className: 'mc-form' },
        field('Name'),
        field('Email'),
        h(
          'div',
          { className: 'mc-form-actions' },
          h(ui.Button, { type: 'submit' }, 'Send message'),
          h(ui.Button, { variant: 'text', type: 'reset' }, 'Clear'),
        ),
      ),
    )
  })
  const rect = (name: string) =>
    page.getByLabel(name, { exact: true }).evaluate((el) => {
      const field = el.closest('.mc-field')!.getBoundingClientRect()
      const label = (el as HTMLInputElement).labels![0]!.getBoundingClientRect()
      return {
        within: el.getBoundingClientRect().top - label.bottom,
        top: field.top,
        bottom: field.bottom,
      }
    })
  const name = await rect('Name')
  const email = await rect('Email')
  expect(name.within).toBeCloseTo(6, 1)
  expect(email.top - name.bottom).toBeCloseTo(16, 1)
  const send = (await page
    .getByRole('button', { name: 'Send message' })
    .boundingBox())!
  const clear = (await page
    .getByRole('button', { name: 'Clear' })
    .boundingBox())!
  expect(send.y - email.bottom).toBeCloseTo(16, 1)
  // The actions keep their own width, side by side.
  expect(clear.x - (send.x + send.width)).toBeCloseTo(8, 1)
})

test('a hint, an error and a choice’s words sit on the scale’s small size at the body leading', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.Field,
          { description: 'We reply here.', error: 'Enter an email' } as never,
          h(ui.Label, null, 'Email address'),
          h(ui.Input, { type: 'email' }),
        ),
        h(ui.Checkbox, { label: 'Subscribe' }),
      ),
    )
  })
  const type = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.fontSize, s.lineHeight]
    })
  expect(await type('.mc-field-description')).toEqual(['14px', '21px'])
  expect(await type('.mc-error')).toEqual(['14px', '21px'])
  expect(await type('.mc-choice')).toEqual(['16px', '24px'])
})
