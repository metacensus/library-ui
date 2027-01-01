import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { runsAxe } from './review-desk'
import { contrast, drawn } from './rules/contrast'
import { expectChoiceOnFirstLine, expectDrawnChoice } from './rules/choice'
import { expectInstant, landed, stops } from './rules/motion'

test.beforeEach(async ({ page }) => {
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
          h(ui.Choice, {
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

/** Unchecks Subscribe and lets that land, then checks it and reads the
 *  tick's transitions held at their start. */
const tick = async (page: Page) => {
  await page.getByLabel('Subscribe').evaluate((el: HTMLInputElement) => {
    if (el.checked) el.click()
    for (const a of el
      .getAnimations({ subtree: true })
      .filter(
        (a) =>
          (a.effect as KeyframeEffect | null)?.pseudoElement === '::before',
      ))
      a.finish()
  })
  await landed(page)
  return page.getByLabel('Subscribe').evaluate((el: HTMLInputElement) => {
    el.click()
    const transitions = el
      .getAnimations({ subtree: true })
      .filter(
        (a) =>
          (a.effect as KeyframeEffect | null)?.pseudoElement === '::before',
      )
    for (const a of transitions) {
      a.pause()
      a.currentTime = 0
    }
    const s = getComputedStyle(el, '::before')
    const first = [
      transitions.map((a) => a.effect!.getComputedTiming().duration),
      s.scale,
      s.filter,
    ] as const
    for (const a of transitions) a.finish()
    return first
  })
}

test('a box first drawn checked shows its tick plainly, with nothing running', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(h(ui.Checkbox, { label: 'Kept', defaultChecked: true }))
  })
  expect(
    await page
      .getByLabel('Kept')
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0)
})

test('the tick blurs in; under reduced motion, by the OS or by `still`, it only fades; after a key it lands at once', async ({
  page,
}) => {
  const [durations, scale, filter] = await tick(page)
  expect(durations.length).toBeGreaterThan(0)
  for (const d of durations) expect(d).toBe(200)
  expect(scale).not.toBe('1')
  expect(filter).not.toBe('blur(0px)')
  await stops(page, async () => {
    const [, scale, filter] = await tick(page)
    expect(['1', 'none']).toContain(scale)
    expect(['blur(0px)', 'none']).toContain(filter)
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.getByLabel('Subscribe').focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('Space')
  await expectInstant(page.getByLabel('Subscribe'))
})

const appearance = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('input.mc-choice-input')].map(
      (el) => getComputedStyle(el).appearance,
    ),
  )

test('an autofilled field keeps its ink at 4.5:1 on its tinted ground in light and dark', async ({
  page,
}) => {
  // No engine lets a test put a field into :autofill, so the rule's own fill
  // and shadow colours are read and drawn under the form, as a field cannot
  // hold the probe `drawn` resolves them with.
  const [fill, shadow] = await page.evaluate(() => {
    const find = (rules: CSSRuleList): CSSStyleRule | undefined => {
      for (const rule of rules) {
        if (
          rule instanceof CSSMediaRule &&
          /forced-colors/.test(rule.conditionText)
        )
          continue
        if (
          rule instanceof CSSStyleRule &&
          rule.selectorText.startsWith('.mc-control') &&
          /autofill/.test(rule.selectorText)
        )
          return rule
        const inner =
          'cssRules' in rule ? find(rule.cssRules as CSSRuleList) : undefined
        if (inner) return inner
      }
    }
    for (const sheet of document.styleSheets) {
      const rule = find(sheet.cssRules)
      if (rule)
        return [
          rule.style.getPropertyValue('-webkit-text-fill-color'),
          rule.style.getPropertyValue('box-shadow'),
        ]
    }
    throw new Error('no autofill rule')
  })
  const ground = shadow!.slice(shadow!.indexOf('color-mix'))
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const [ink, tint] = await drawn(page.locator('form'), [fill!, ground])
    expect(contrast(ink!, tint!), scheme).toBeGreaterThanOrEqual(4.5)
  }
})

test('a disabled control fades under a not-allowed cursor; a read-only one keeps its ink at 4.5:1 on the surface under an arrow, in light and dark', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const field = (label: string, control: ReturnType<typeof h>) =>
      h(ui.Field, {
        key: label,
        children: [h(ui.Label, { key: 'label' }, label), control],
      })
    const option = h('option', null, 'Canada')
    return mount(
      h(
        'form',
        null,
        field('Live', h(ui.Input, { key: 'control', defaultValue: 'Ana' })),
        field('Off input', h(ui.Input, { key: 'control', disabled: true })),
        field('Off notes', h(ui.Textarea, { key: 'control', disabled: true })),
        field(
          'Off country',
          h(ui.Select, { key: 'control', disabled: true }, option),
        ),
        field(
          'Fixed input',
          h(ui.Input, { key: 'control', readOnly: true, defaultValue: 'Ana' }),
        ),
        field(
          'Fixed notes',
          h(ui.Textarea, { key: 'control', readOnly: true, defaultValue: 'A' }),
        ),
      ),
    )
  })
  const look = (name: string) =>
    page
      .getByLabel(name, { exact: true })
      .evaluate((el) => [
        getComputedStyle(el).opacity,
        getComputedStyle(el).cursor,
      ])
  expect((await look('Live'))[0]).toBe('1')
  for (const name of ['Off input', 'Off notes', 'Off country'])
    expect(await look(name), name).toEqual(['0.5', 'not-allowed'])
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const [, live] = await drawn(page.getByLabel('Live'), [
      'color',
      'background-color',
    ])
    for (const name of ['Fixed input', 'Fixed notes']) {
      expect(await look(name), name).toEqual(['1', 'default'])
      const [ink, ground] = await drawn(page.getByLabel(name), [
        'color',
        'background-color',
      ])
      expect(ground, `${name} in ${scheme}`).not.toEqual(live)
      expect(
        contrast(ink!, ground!),
        `${name} in ${scheme}`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  }
})

test('the inputs are the platform’s on paper', async ({ page }) => {
  expect(await appearance(page)).toEqual(Array(4).fill('none'))
  await page.emulateMedia({ media: 'print' })
  expect(await appearance(page)).toEqual(Array(4).fill('auto'))
  // On screen a radio's dot transitions, so the switch to print lands first.
  await landed(page)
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

test(
  'the form, its error shown, has no accessibility violations in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      await landed(page)
      expect(
        (await new AxeBuilder({ page }).analyze()).violations,
        scheme,
      ).toEqual([])
    }
  },
)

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
  if (runsAxe(page))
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

test('in a Form the Fields sit a gap between apart, more than a label sits from its control, and the actions row is last', async ({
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
        ui.Form,
        { onSubmit: () => {} },
        field('Name'),
        field('Email'),
        h(ui.FormActions, {
          action: h(
            ui.SubmitButton,
            { pendingLabel: 'Sending', doneLabel: 'Sent' },
            'Send message',
          ),
          secondaryActions: h(
            ui.Button,
            { variant: 'text', type: 'reset' },
            'Clear',
          ),
        }),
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
  expect(name.within).toBeCloseTo(8, 1)
  expect(email.top - name.bottom).toBeCloseTo(24, 1)
  const send = (await page
    .getByRole('button', { name: 'Send message' })
    .boundingBox())!
  const clear = (await page
    .getByRole('button', { name: 'Clear' })
    .boundingBox())!
  expect(send.y - email.bottom).toBeCloseTo(24, 1)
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

test.describe('the form pattern', () => {
  /** Mounts a Form of a required name and email, a fold holding a required
   *  protocol, and FormActions; each onSubmit is logged to `window.calls`,
   *  and resolves after `ms`. */
  const pattern = (page: Page, ms = 300) =>
    page.evaluate((ms) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      const field = (label: string, props: object) =>
        h(ui.Field, {
          messages: { valueMissing: `Enter ${label}.` },
          children: [
            h(ui.Label, { key: 'label' }, label),
            h(ui.Input, { key: 'control', name: label, ...props }),
          ],
        })
      return mount(
        h(
          ui.Form,
          {
            onSubmit: (_: unknown, data: FormData) => {
              calls.push([...data])
              return new Promise((done) => setTimeout(done, ms))
            },
          },
          field('Name', { required: true }),
          field('Email', { required: true, type: 'email' }),
          h(ui.Disclosure, {
            label: 'More options',
            children: field('Protocol', { required: true }),
          }),
          h(ui.FormActions, {
            action: h(
              ui.SubmitButton,
              { pendingLabel: 'Sending invite', doneLabel: 'Invite sent' },
              'Send invite',
            ),
            secondaryActions: h(ui.Button, { variant: 'text' }, 'Cancel'),
            destructiveAction: h(
              ui.Button,
              { variant: 'secondary', danger: true },
              'Delete draft',
            ),
          }),
        ),
      )
    }, ms)
  const error = (page: Page, name: string) =>
    page
      .locator('.mc-field', { has: page.getByLabel(name) })
      .locator('.mc-error')
  const fill = async (page: Page) => {
    await page.getByLabel('Name').fill('Ana')
    await page.getByLabel('Email').fill('ana@example.org')
    await page.getByText('More options').click()
    await page.getByLabel('Protocol').fill('P-1')
  }

  test('no error while typing or for a field focus only passed through, one as focus leaves a field typed in, cleared on the first valid keystroke', async ({
    page,
  }) => {
    await pattern(page)
    const email = page.getByLabel('Email')
    await page.getByLabel('Name').focus()
    await page.keyboard.press('Tab')
    await expect(email).toBeFocused()
    await expect(error(page, 'Name')).toHaveCount(0)
    await page.keyboard.type('ana')
    await expect(error(page, 'Email')).toHaveCount(0)
    await page.getByLabel('Name').focus()
    await expect(error(page, 'Email')).toBeVisible()
    await expect(email).toHaveAttribute('aria-invalid', 'true')
    await email.focus()
    await page.keyboard.type('@example')
    await expect(error(page, 'Email')).toHaveCount(0)
    await expect(error(page, 'Name')).toHaveCount(0)
    await page.getByLabel('Name').fill('A')
    await page.getByLabel('Name').fill('')
    await email.focus()
    await expect(error(page, 'Name')).toHaveText('Enter Name.')
  })

  test('a reset, by its button or a script, clears each error and recounts a Textarea', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          ui.Form,
          { onSubmit: () => {} },
          h(ui.Field, {
            children: [
              h(ui.Label, { key: 'label' }, 'Name'),
              h(ui.Input, { key: 'control', required: true }),
            ],
          }),
          h(ui.Field, {
            children: [
              h(ui.Label, { key: 'label' }, 'Note'),
              h(ui.Textarea, { key: 'control', maxLength: 20 }),
            ],
          }),
          h(ui.Button, { type: 'submit' }, 'Save'),
          h(ui.Button, { type: 'reset', variant: 'secondary' }, 'Reset'),
        ),
      )
    })
    const count = page.locator('.mc-field-count [aria-hidden]')
    for (const reset of [
      () => page.getByRole('button', { name: 'Reset' }).click(),
      () => page.locator('form').evaluate((f: HTMLFormElement) => f.reset()),
    ]) {
      await page.getByLabel('Note').fill('hello')
      await expect(count).toHaveText('5 of 20')
      await page.getByRole('button', { name: 'Save' }).click()
      await expect(error(page, 'Name')).toBeVisible()
      await reset()
      await expect(count).toHaveText('0 of 20')
      await expect(page.locator('.mc-error')).toHaveCount(0)
      await page.getByLabel('Name').focus()
      await page.keyboard.press('Tab')
      await expect(page.locator('.mc-error')).toHaveCount(0)
    }
  })

  test('a submit with invalid fields calls nothing, shows each error, opens the fold and focuses the first', async ({
    page,
  }) => {
    await pattern(page)
    await page.getByLabel('Name').fill('Ana')
    await page.getByRole('button', { name: 'Send invite' }).click()
    expect(await page.evaluate(() => window.calls)).toEqual([])
    await expect(error(page, 'Email')).toBeVisible()
    await expect(error(page, 'Protocol')).toBeVisible()
    await expect(page.locator('details.mc-disclosure')).toHaveAttribute('open')
    await expect(page.getByLabel('Email')).toBeFocused()
  })

  test('a closed Disclosure opens for its invalid field alone', async ({
    page,
  }) => {
    await pattern(page)
    await page.getByLabel('Name').fill('Ana')
    await page.getByLabel('Email').fill('ana@example.org')
    await expect(page.locator('details.mc-disclosure')).not.toHaveAttribute(
      'open',
    )
    await page.getByLabel('Email').press('Enter')
    await expect(page.locator('details.mc-disclosure')).toHaveAttribute('open')
    await expect(page.getByLabel('Protocol')).toBeFocused()
  })

  test('Enter in a field submits, and a double click sends once', async ({
    page,
  }) => {
    await pattern(page, 1200)
    await fill(page)
    await page.getByLabel('Protocol').press('Enter')
    await expect(
      page.getByRole('button', { name: 'Sending invite' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Invite sent' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Send invite' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Send invite' }).dblclick()
    await expect(
      page.getByRole('button', { name: 'Invite sent' }),
    ).toBeVisible()
    expect(await page.evaluate(() => window.calls.length)).toBe(2)
  })

  test('Cmd or Ctrl+Enter in a Textarea submits through the guard, once while held; Enter adds a line', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          ui.Form,
          {
            onSubmit: (_: unknown, data: FormData) => {
              calls.push([...data])
              return new Promise((done) => setTimeout(done, 600))
            },
          },
          h(ui.Field, {
            messages: { valueMissing: 'Enter a note.' },
            children: [
              h(ui.Label, { key: 'label' }, 'Note'),
              h(ui.Textarea, { key: 'control', name: 'note', required: true }),
            ],
          }),
          h(ui.FormActions, {
            action: h(
              ui.SubmitButton,
              {
                name: 'via',
                value: 'save',
                pendingLabel: 'Saving',
                doneLabel: 'Saved',
              },
              'Save',
            ),
          }),
        ),
      )
    })
    const note = page.getByLabel('Note')
    await note.focus()
    await page.keyboard.press('ControlOrMeta+Enter')
    expect(await page.evaluate(() => window.calls)).toEqual([])
    await expect(note).toHaveAccessibleDescription('Enter a note.')
    await page.keyboard.type('One')
    await page.keyboard.press('Enter')
    await page.keyboard.type('two')
    await expect(note).toHaveValue('One\ntwo')
    await page.keyboard.down('ControlOrMeta')
    await page.keyboard.down('Enter')
    await page.keyboard.down('Enter')
    await page.keyboard.up('Enter')
    await page.keyboard.up('ControlOrMeta')
    // Busy at once, while its words keep to the idle ones until the wait shows.
    await expect(page.getByRole('button', { name: 'Save' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
    await page.keyboard.press('Control+Enter')
    await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible()
    expect(await page.evaluate(() => window.calls)).toEqual([
      [
        ['note', 'One\ntwo'],
        ['via', 'save'],
      ],
    ])
    await expect(note).toHaveValue('One\ntwo')
  })

  test('FormActions runs the primary, the secondary and the destructive one in DOM order, the last at the far end', async ({
    page,
  }) => {
    await pattern(page)
    const names = await page
      .locator('.mc-form-actions-row button')
      .evaluateAll((els) =>
        els.map(
          (el) =>
            (el.querySelector('.mc-button-row:not(.mc-button-reserve)') ?? el)
              .textContent,
        ),
      )
    expect(names).toEqual(['Send invite', 'Cancel', 'Delete draft'])
    const row = (await page.locator('.mc-form-actions-row').boundingBox())!
    const destroy = (await page
      .getByRole('button', { name: 'Delete draft' })
      .boundingBox())!
    expect(destroy.x + destroy.width).toBeCloseTo(row.x + row.width, 0)
  })

  test('under 24rem of its own width FormActions stacks full width, in the same order', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 340, height: 700 })
    await pattern(page)
    await landed(page)
    const boxes = await page
      .locator('.mc-form-actions-row .mc-button')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect()
          return [r.top, r.width]
        }),
      )
    const row = await page
      .locator('.mc-form-actions-row')
      .evaluate((el) => el.getBoundingClientRect().width)
    for (let i = 1; i < boxes.length; i++)
      expect(boxes[i]![0]).toBeGreaterThan(boxes[i - 1]![0]!)
    for (const [, width] of boxes) expect(width).toBeCloseTo(row, 0)
  })

  test('a failed submit says why above the actions, and the submit reads as the retry', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          ui.Form,
          {
            onSubmit: () =>
              Promise.reject(new Error('The server did not answer.')),
          },
          h(ui.FormActions, {
            action: h(
              ui.SubmitButton,
              { pendingLabel: 'Sending', doneLabel: 'Sent' },
              'Send',
            ),
          }),
        ),
      )
    })
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByRole('alert')).toHaveText(
      'The server did not answer.',
    )
    await expect(page.getByRole('button', { name: 'Send' })).toBeVisible()
  })
})
