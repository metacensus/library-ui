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
