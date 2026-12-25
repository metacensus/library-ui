import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { RefObject } from 'react'
import type { ButtonBadge } from '@metacensus/library-ui'

/** Compile-only: `ref` is typed for the element Button renders. */
export function typeChecks(ui: typeof window.harness.ui) {
  const buttonRef = { current: null } as RefObject<HTMLButtonElement | null>
  const anchorRef = { current: null } as RefObject<HTMLAnchorElement | null>
  const divRef = { current: null } as RefObject<HTMLDivElement | null>
  ui.Button({ ref: buttonRef, children: 'Save' })
  ui.Button({ href: '/x', ref: anchorRef, children: 'Open' })
  // @ts-expect-error a div's ref on a button
  ui.Button({ ref: divRef, children: 'Save' })
  ui.Button({
    badges: ['user-signature', 'hash-chain'],
    badgesLabel: 'Signs it',
    badgesHref: '/marks',
    children: 'Record',
  })
  // @ts-expect-error a link has no badges
  ui.Button({ href: '/x', badges: ['user-signature'], children: 'Open' })
  // @ts-expect-error a badge is one of three kinds
  ui.Button({ badges: ['padlock'], children: 'Record' })
}

const actions = ['primary', 'secondary', 'text', 'danger'] as const

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate((actions) => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    const button = (name: string, props: object) =>
      h(ui.Button, { ...props, onClick: () => calls.push([name]) }, name)
    const ground = (name: string, background: string) =>
      h(
        'div',
        { style: { background, padding: '1rem' } },
        button(name, { variant: 'inverse' }),
      )
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Buttons'),
        h('a', { href: '#' }, 'Before'),
        ...actions.map((variant) => button(variant, { variant })),
        button('disabled', { disabled: true }),
        h(ui.Button, { variant: 'secondary', href: '#target' }, 'link'),
        // The README puts inverse on these two grounds.
        ground('inverse on fill', 'var(--mc-fill-solid)'),
        ground('inverse on night', 'var(--mc-night)'),
        h('a', { href: '#' }, 'After'),
      ),
    )
  }, actions)
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth, s.outlineColor]
  })

test('Tab runs every enabled button and the link in order, each with its ring', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to buttons and links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const name of [...actions, 'link']) {
    await page.keyboard.press(tab)
    await expect(
      page.getByRole(name === 'link' ? 'link' : 'button', { name }),
    ).toBeFocused()
    expect((await ring(page)).slice(0, 2), name).toEqual(['solid', '2px'])
  }
  for (const name of ['inverse on fill', 'inverse on night']) {
    await page.keyboard.press(tab)
    await expect(page.getByRole('button', { name })).toBeFocused()
    expect(await ring(page), name).toEqual([
      'solid',
      '2px',
      'rgb(255, 255, 255)',
    ])
  }
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('Enter and Space each press a focused button once, and Enter follows the link', async ({
  page,
}) => {
  for (const name of actions) {
    await page.getByRole('button', { name }).focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press(' ')
  }
  await expect
    .poll(() => page.evaluate(() => window.calls))
    .toEqual(actions.flatMap((name) => [[name], [name]]))
  await page.getByRole('link', { name: 'link' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#target$/)
})

test('the buttons have no accessibility violations in light and dark', async ({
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

test('an aria-disabled button looks like a disabled one, at rest and on hover, in every variant', async ({
  page,
}) => {
  const variants = [...actions, 'inverse'] as const
  await page.evaluate((variants) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Unavailable'),
        ...variants.flatMap((variant) => [
          h(ui.Button, { variant, disabled: true }, `${variant} disabled`),
          h(ui.Button, { variant, 'aria-disabled': true }, `${variant} aria`),
        ]),
        h(ui.IconButton, {
          icon: h(ui.CloseIcon),
          label: 'icon disabled',
          variant: 'text',
          disabled: true,
        }),
        h(ui.IconButton, {
          icon: h(ui.CloseIcon),
          label: 'icon aria',
          variant: 'text',
          'aria-disabled': true,
        }),
      ),
    )
  }, variants)
  const look = (name: string) =>
    page.getByRole('button', { name, exact: true }).evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.backgroundColor, s.opacity, s.cursor, s.textDecorationLine]
    })
  const pairs: [string, string][] = [
    ...variants.map((v): [string, string] => [`${v} disabled`, `${v} aria`]),
    ['icon disabled', 'icon aria'],
  ]
  for (const [disabled, aria] of pairs) {
    expect(await look(aria), `${aria} at rest`).toEqual(await look(disabled))
    // Use the page's own pointer: a disabled button takes no hover in Playwright's check.
    const rest = await look(aria)
    await page.getByRole('button', { name: aria, exact: true }).hover({
      force: true,
    })
    expect(await look(aria), `${aria} on hover`).toEqual(rest)
    await page.getByRole('button', { name: disabled, exact: true }).hover({
      force: true,
    })
    expect(await look(disabled), `${disabled} on hover`).toEqual(rest)
  }
})

test('a compact button is at least 24px in every variant, rings like the default, and leaves the default box alone', async ({
  page,
  browserName,
}) => {
  const variants = [...actions, 'inverse'] as const
  await page.evaluate((variants) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Compact'),
        h('a', { href: '#' }, 'Before'),
        ...variants.flatMap((variant) => [
          h(ui.Button, { variant, size: 'compact' }, `${variant} compact`),
          h(ui.Button, { variant }, `${variant} default`),
        ]),
        h(
          ui.Button,
          { variant: 'text', size: 'compact', href: '#x' },
          'link compact',
        ),
      ),
    )
  }, variants)
  const box = (name: string, role: 'button' | 'link' = 'button') =>
    page.getByRole(role, { name, exact: true }).evaluate((el) => {
      const { width, height } = el.getBoundingClientRect()
      return { width, height, font: getComputedStyle(el).fontSize }
    })
  const defaultBox = await box('primary default')
  expect(
    await page
      .getByRole('button', { name: 'primary default', exact: true })
      .evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.paddingBlock, s.paddingInline, s.borderWidth, s.fontSize]
      }),
  ).toEqual(['8px', '16px', '1px', '16px'])
  for (const variant of variants) {
    const compact = await box(`${variant} compact`)
    expect(compact.width, variant).toBeGreaterThanOrEqual(24)
    expect(compact.height, variant).toBeGreaterThanOrEqual(24)
    expect(compact.height, variant).toBeLessThan(defaultBox.height)
    expect(compact.font, variant).toBe('14px')
    // The default size's box is the same in every variant it shares.
    expect((await box(`${variant} default`)).height, variant).toBe(
      defaultBox.height,
    )
  }
  const link = await box('link compact', 'link')
  expect(link.height).toBeGreaterThanOrEqual(24)
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  const focusRing = async (name: string) => {
    await page.keyboard.press(tab)
    await expect(page.getByRole('button', { name, exact: true })).toBeFocused()
    return page.evaluate(() => {
      const s = getComputedStyle(document.activeElement!)
      return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset]
    })
  }
  await page.getByRole('link', { name: 'Before' }).focus()
  for (const variant of variants) {
    const compact = await focusRing(`${variant} compact`)
    expect(compact, variant).toEqual(await focusRing(`${variant} default`))
    expect(compact.slice(0, 2), variant).toEqual(['solid', '2px'])
  }
})

test('a button with badges keeps its words as its name, is described by what the press makes after its own description, and hides its marks', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Badges'),
        h('p', { id: 'hint' }, 'Saves the value.'),
        h(ui.Button, { badges: ['user-signature'] }, 'Record value'),
        h(
          ui.Button,
          {
            badges: ['user-signature', 'org-signature', 'hash-chain'],
            'aria-describedby': 'hint',
          },
          'Publish',
        ),
        h(
          ui.Button,
          {
            badges: ['user-signature', 'user-signature'],
            badgesLabel: 'Twice',
          },
          'Create topic',
        ),
      ),
    )
  })
  const record = page.getByRole('button', { name: 'Record value' })
  await expect(record).toHaveAccessibleName('Record value')
  await expect(record).toHaveAccessibleDescription('Signs with your passkey')
  await expect(
    page.getByRole('button', { name: 'Publish' }),
  ).toHaveAccessibleDescription(
    'Saves the value. Signs with your passkey. An organization signs it. Recorded in the hash chain',
  )
  await expect(
    page.getByRole('button', { name: 'Create topic' }),
  ).toHaveAccessibleDescription('Twice')
  await expect(page.locator('.mc-badge-strip').first()).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  expect(await record.ariaSnapshot()).toBe('- button "Record value"')
  // No control sits in a control, and the panel without a link adds no stop.
  expect(
    await page
      .locator('button')
      .evaluateAll(
        (all) =>
          all.filter((el) => el.querySelector('a, button, [tabindex]')).length,
      ),
  ).toBe(0)
  expect(await page.locator('.mc-badge-link').count()).toBe(0)
})

for (const dir of ['ltr', 'rtl'] as const)
  test(`in ${dir} the badges stand on the button's top edge clear of its label, the last at its end corner, overlapping toward its start, none past its end edge, and the label stays centred, in every variant and size`, async ({
    page,
  }) => {
    const variants = [...actions, 'inverse'] as const
    const sizes = ['default', 'compact'] as const
    const kinds: ButtonBadge[][] = [
      ['user-signature'],
      ['user-signature', 'org-signature'],
      ['user-signature', 'org-signature', 'hash-chain'],
    ]
    await page.evaluate(
      ({ variants, sizes, kinds, dir }) => {
        document.documentElement.dir = dir
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            { style: { padding: '2rem' } },
            ...variants.flatMap((variant) =>
              sizes.flatMap((size) =>
                kinds.map((badges, i) =>
                  h(
                    'div',
                    {
                      key: `${variant}-${size}-${i}`,
                      style: { margin: '1rem' },
                    },
                    h(
                      ui.Button,
                      {
                        variant,
                        size,
                        badges,
                        id: `b-${variant}-${size}-${i}`,
                      },
                      `${variant} ${size}`,
                    ),
                  ),
                ),
              ),
            ),
          ),
        )
      },
      { variants, sizes, kinds, dir },
    )
    for (const variant of variants)
      for (const size of sizes)
        for (const [i, badges] of kinds.entries()) {
          const name = `${variant} ${size} ${badges.length}`
          const at = await page
            .locator(`#b-${variant}-${size}-${i}`)
            .evaluate((el, dir) => {
              const box = el.getBoundingClientRect()
              const wrap = el.parentElement!
              const marks = [
                ...wrap.querySelectorAll<HTMLElement>(
                  '.mc-badge-strip > .mc-badge',
                ),
              ].map((m) => m.getBoundingClientRect())
              const ends = marks.map((m) => (dir === 'ltr' ? m.right : m.left))
              const range = document.createRange()
              range.selectNodeContents(el.firstChild!)
              const text = range.getBoundingClientRect()
              const ink = getComputedStyle(el).color
              const pen = document.createElement('canvas').getContext('2d')!
              pen.font = getComputedStyle(el).font
              const tall = pen.measureText('l')
              const letters =
                text.top +
                tall.fontBoundingBoxAscent -
                tall.actualBoundingBoxAscent
              return {
                n: marks.length,
                clear: letters - Math.max(...marks.map((m) => m.bottom)),
                centre: marks.map((m) => m.top + m.height / 2 - box.top),
                end:
                  dir === 'ltr'
                    ? box.right - Math.max(...marks.map((m) => m.right))
                    : Math.min(...marks.map((m) => m.left)) - box.left,
                last: dir === 'ltr' ? ends.at(-1)! : -ends.at(-1)!,
                most: dir === 'ltr' ? Math.max(...ends) : -Math.min(...ends),
                overlaps: marks
                  .slice(1)
                  .map((m, j) =>
                    dir === 'ltr'
                      ? marks[j]!.right - m.left
                      : m.right - marks[j]!.left,
                  ),
                width: marks[0]!.width,
                label: text.top + text.height / 2 - (box.top + box.height / 2),
                icon: parseFloat(
                  getComputedStyle(
                    wrap.querySelector('.mc-badge-strip .mc-icon')!,
                  ).width,
                ),
                font: parseFloat(getComputedStyle(el).fontSize),
                ink,
              }
            }, dir)
          expect(at.n, name).toBe(badges.length)
          const rise = size === 'compact' ? 3 : 0
          for (const c of at.centre)
            expect(Math.abs(c + rise), name).toBeLessThan(1.5)
          expect(at.clear, `${name} clears its label`).toBeGreaterThan(0)
          expect(at.end, name).toBeGreaterThanOrEqual(-0.01)
          expect(at.end, name).toBeLessThan(1)
          expect(at.last, name).toBe(at.most)
          for (const o of at.overlaps) {
            expect(o, name).toBeGreaterThan(1)
            expect(o, name).toBeLessThan(at.width / 2)
          }
          expect(Math.abs(at.label), name).toBeLessThan(1.5)
          expect(Math.abs(at.icon - at.font), name).toBeLessThan(2)
        }
  })

test('badges stay outside the button element, so no control nests in a control, and a press elsewhere on the button still presses', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    return mount(
      h(
        'main',
        { style: { padding: '3rem' } },
        h(
          ui.Button,
          {
            badges: ['user-signature'],
            badgesHref: '#marks',
            onClick: () => window.calls.push(['press']),
          },
          'Record',
        ),
      ),
    )
  })
  expect(
    await page
      .locator('button')
      .evaluate((el) => el.querySelector('*:not([hidden])')),
  ).toBeNull()
  await page
    .getByRole('button', { name: 'Record' })
    .click({ position: { x: 20, y: 20 } })
  expect(await page.evaluate(() => window.calls)).toEqual([['press']])
})

test('buttons with badges have no accessibility violations in light and dark', async ({
  page,
}) => {
  await page.evaluate((actions) => {
    const { ui, h, mount } = window.harness
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Signs'),
        ...actions.map((variant) =>
          h(
            ui.Button,
            { variant, badges: ['user-signature', 'hash-chain'], key: variant },
            variant,
          ),
        ),
        h(ui.Button, { size: 'compact', badges: ['org-signature'] }, 'compact'),
      ),
    )
  }, actions)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect(
      (await new AxeBuilder({ page }).analyze()).violations,
      scheme,
    ).toEqual([])
  }
})

test('a busy Button draws a spinner once the wait lasts, keeping its width, words and colour', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h('main', null, h(ui.Button, { id: 'save' }, 'Save the protocol')),
    )
  })
  const button = page.locator('#save')
  const before = await button.evaluate((el) => ({
    width: el.getBoundingClientRect().width,
    color: getComputedStyle(el).color,
    background: getComputedStyle(el).backgroundColor,
  }))
  await button.evaluate((el) => el.setAttribute('aria-busy', 'true'))
  const spinner = () =>
    button.evaluate((el) => Number(getComputedStyle(el, '::after').opacity))
  expect(await spinner()).toBeLessThan(0.5)
  await expect.poll(spinner).toBe(1)
  await expect(button).toHaveText('Save the protocol')
  expect(
    await button.evaluate((el) => ({
      width: el.getBoundingClientRect().width,
      color: getComputedStyle(el).color,
      background: getComputedStyle(el).backgroundColor,
    })),
  ).toEqual(before)
})
