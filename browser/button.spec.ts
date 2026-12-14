import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { RefObject } from 'react'

/** Compile-only: `ref` is typed for the element Button renders. */
export function typeChecks(ui: typeof window.harness.ui) {
  const buttonRef = { current: null } as RefObject<HTMLButtonElement | null>
  const anchorRef = { current: null } as RefObject<HTMLAnchorElement | null>
  const divRef = { current: null } as RefObject<HTMLDivElement | null>
  ui.Button({ ref: buttonRef, children: 'Save' })
  ui.Button({ href: '/x', ref: anchorRef, children: 'Open' })
  // @ts-expect-error a div's ref on a button
  ui.Button({ ref: divRef, children: 'Save' })
  ui.Button({ signs: true, signsLabel: 'Signs it', children: 'Record' })
  // @ts-expect-error a link never signs
  ui.Button({ href: '/x', signs: true, children: 'Open' })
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

test('a signing button keeps its words as its name, is described as signing after its own description, and hides its key', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Signs'),
        h('p', { id: 'hint' }, 'Saves the value.'),
        h(ui.Button, { signs: true }, 'Record value'),
        h(
          ui.Button,
          { signs: true, signsLabel: 'Signs it', 'aria-describedby': 'hint' },
          'Publish',
        ),
      ),
    )
  })
  const record = page.getByRole('button', { name: 'Record value' })
  await expect(record).toHaveAccessibleName('Record value')
  await expect(record).toHaveAccessibleDescription('Signs with your passkey')
  await expect(
    page.getByRole('button', { name: 'Publish' }),
  ).toHaveAccessibleDescription('Saves the value. Signs it')
  await expect(record.locator('.mc-button-key')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  expect(await record.ariaSnapshot()).toBe('- button "Record value"')
})

for (const dir of ['ltr', 'rtl'] as const)
  test(`in ${dir} the key sits inside the top-end corner, clear of the words, in every variant and size`, async ({
    page,
  }) => {
    const variants = [...actions, 'inverse'] as const
    await page.evaluate(
      ({ variants, dir }) => {
        document.documentElement.dir = dir
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            ...variants.flatMap((variant) =>
              (['default', 'compact'] as const).map((size) =>
                h(
                  ui.Button,
                  { variant, size, signs: true, key: `${variant}-${size}` },
                  `${variant} ${size}`,
                ),
              ),
            ),
          ),
        )
      },
      { variants, dir },
    )
    for (const variant of variants)
      for (const size of ['default', 'compact'] as const) {
        const name = `${variant} ${size}`
        const at = await page
          .getByRole('button', { name, exact: true })
          .evaluate((el, dir) => {
            const box = el.getBoundingClientRect()
            const key = el.querySelector('.mc-button-key')!
            const mark = key.getBoundingClientRect()
            const words = document.createRange()
            words.selectNodeContents(el.firstChild!)
            const text = words.getBoundingClientRect()
            const end =
              dir === 'ltr' ? box.right - mark.right : mark.left - box.left
            return {
              top: mark.top - box.top,
              end,
              clear:
                dir === 'ltr' ? mark.left - text.right : text.left - mark.right,
              inside: mark.bottom <= box.bottom && mark.width > 0,
              ink: getComputedStyle(el).color,
              stroke: getComputedStyle(key).stroke,
            }
          }, dir)
        expect(at.top, name).toBeGreaterThan(0)
        // 4px inside the padding edge, plus a 1px border on the outlined variants.
        expect(at.top, name).toBeLessThanOrEqual(6)
        expect(at.end, name).toBeGreaterThan(0)
        expect(at.end, name).toBeLessThanOrEqual(6)
        expect(at.clear, name).toBeGreaterThanOrEqual(2)
        expect(at.inside, name).toBe(true)
        expect(at.stroke, name).toBe(at.ink)
      }
  })

test("the key lies inside the button's padding box and off its label, in every variant and size, on one line and wrapped", async ({
  page,
}) => {
  const variants = [...actions, 'inverse'] as const
  const words = 'Request to join this organisation and wait for approval'
  await page.evaluate(
    ({ variants, words }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          ...(['default', 'compact'] as const).map((size) =>
            h(
              ui.Button,
              { size, signs: true, id: `icon-${size}`, key: `icon-${size}` },
              h('span', {
                style: {
                  display: 'inline-block',
                  inlineSize: '1rem',
                  blockSize: '1rem',
                },
              }),
              'Upload',
            ),
          ),
          ...variants.flatMap((variant) =>
            (['default', 'compact'] as const).flatMap((size) => [
              h(
                ui.Button,
                { variant, size, signs: true, key: `${variant}-${size}` },
                `${variant} ${size}`,
              ),
              h(
                'div',
                {
                  key: `${variant}-${size}-wrapped`,
                  style: { inlineSize: '9rem' },
                },
                h(
                  ui.Button,
                  {
                    variant,
                    size,
                    signs: true,
                    id: `wrapped-${variant}-${size}`,
                    style: { whiteSpace: 'normal', maxInlineSize: '100%' },
                  },
                  words,
                ),
              ),
            ]),
          ),
        ),
      )
    },
    { variants, words },
  )
  const measure = (el: Element) => {
    const box = el.getBoundingClientRect()
    const pad = {
      left: box.left + el.clientLeft,
      top: box.top + el.clientTop,
      right: box.left + el.clientLeft + el.clientWidth,
      bottom: box.top + el.clientTop + el.clientHeight,
    }
    const mark = el.querySelector('.mc-button-key')!.getBoundingClientRect()
    const lines = [...el.childNodes]
      .filter(
        (n) =>
          n !== el.querySelector('.mc-button-key') &&
          !(n instanceof HTMLElement && n.hidden),
      )
      .flatMap((n) => {
        const range = document.createRange()
        range.selectNodeContents(n)
        return [...range.getClientRects()]
      })
      .filter((r) => r.width > 0)
    return {
      inside:
        mark.left >= pad.left - 0.01 &&
        mark.right <= pad.right + 0.01 &&
        mark.top >= pad.top - 0.01 &&
        mark.bottom <= pad.bottom + 0.01,
      size: mark.width,
      lines: lines.length,
      hits: lines.filter(
        (r) =>
          r.left < mark.right &&
          r.right > mark.left &&
          r.top < mark.bottom &&
          r.bottom > mark.top,
      ).length,
    }
  }
  for (const size of ['default', 'compact'] as const) {
    const icon = await page.locator(`#icon-${size}`).evaluate(measure)
    expect(icon.inside, `icon ${size}`).toBe(true)
    expect(icon.hits, `icon ${size}`).toBe(0)
  }
  for (const variant of variants)
    for (const size of ['default', 'compact'] as const) {
      const one = await page
        .getByRole('button', { name: `${variant} ${size}`, exact: true })
        .evaluate(measure)
      expect(one.inside, `${variant} ${size}`).toBe(true)
      expect(one.hits, `${variant} ${size}`).toBe(0)
      expect(one.size, `${variant} ${size}`).toBeGreaterThanOrEqual(
        size === 'compact' ? 10 : 12,
      )
      const wrapped = await page
        .locator(`#wrapped-${variant}-${size}`)
        .evaluate(measure)
      expect(wrapped.lines, `${variant} ${size} wrapped`).toBeGreaterThan(1)
      expect(wrapped.inside, `${variant} ${size} wrapped`).toBe(true)
      expect(wrapped.hits, `${variant} ${size} wrapped`).toBe(0)
    }
})

test('signing buttons have no accessibility violations in light and dark', async ({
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
          h(ui.Button, { variant, signs: true, key: variant }, variant),
        ),
        h(ui.Button, { size: 'compact', signs: true }, 'compact'),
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
