import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { RefObject } from 'react'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  landed,
  release,
  stops,
} from './rules/motion'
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

declare global {
  interface Window {
    /** Each tapped button's fill at its `click`. */
    fills: string[]
  }
}

/** Each variant on the page ground, and `danger`, its intent on a primary. */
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
        ...actions.map((variant) =>
          button(
            variant,
            variant === 'danger' ? { danger: true } : { variant },
          ),
        ),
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

test(
  'the buttons have no accessibility violations in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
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
  },
)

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
          h(
            ui.Button,
            {
              ...(variant === 'danger' ? { danger: true } : { variant }),
              disabled: true,
            },
            `${variant} disabled`,
          ),
          h(
            ui.Button,
            {
              ...(variant === 'danger' ? { danger: true } : { variant }),
              'aria-disabled': true,
            },
            `${variant} aria`,
          ),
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
          h(
            ui.Button,
            {
              ...(variant === 'danger' ? { danger: true } : { variant }),
              size: 'compact',
            },
            `${variant} compact`,
          ),
          h(
            ui.Button,
            variant === 'danger' ? { danger: true } : { variant },
            `${variant} default`,
          ),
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
  expect(defaultBox.height).toBe(44)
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

test('a large button is 64px tall at the large text size, about 1.5× the default, as a button, a link and a button with badges', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Button, null, 'Default'),
        h(ui.Button, { size: 'large' }, 'Join us'),
        h(ui.Button, { size: 'large', href: '#join' }, 'Join link'),
        h(ui.Button, { size: 'large', badges: ['user-signature'] }, 'Publish'),
      ),
    )
  })
  const box = (name: string, role: 'button' | 'link' = 'button') =>
    page.getByRole(role, { name, exact: true }).evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        height: el.getBoundingClientRect().height,
        font: s.fontSize,
        padding: [s.paddingBlockStart, s.paddingInlineStart],
      }
    })
  const base = await box('Default')
  for (const [name, role] of [
    ['Join us', 'button'],
    ['Join link', 'link'],
    ['Publish', 'button'],
  ] as const) {
    const large = await box(name, role)
    expect(large.height, name).toBe(64)
    expect(large.height / base.height, name).toBeCloseTo(1.5, 0)
    expect(large.font, name).toBe('20px')
    // Badges add room above the words of their own.
    if (name !== 'Publish')
      expect(large.padding, name).toEqual(['16px', '32px'])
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
                        ...(variant === 'danger'
                          ? { danger: true }
                          : { variant }),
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

test(
  'buttons with badges have no accessibility violations in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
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
              {
                ...(variant === 'danger' ? { danger: true } : { variant }),
                badges: ['user-signature', 'hash-chain'],
                key: variant,
              },
              variant,
            ),
          ),
          h(
            ui.Button,
            { size: 'compact', badges: ['org-signature'] },
            'compact',
          ),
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
  },
)

test.describe('on a touch screen', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'emulates touch')
  test.use({ hasTouch: true, isMobile: true })

  /** Each fill is read at the tap's `click`, while Chromium holds `:active`
   *  after a tap. */
  test('a tapped button keeps its resting fill', async ({ page }) => {
    const rest = await page.evaluate((actions) => {
      const fill = (b: Element) => getComputedStyle(b).backgroundColor
      window.fills = []
      document.addEventListener('click', (e) =>
        window.fills.push(fill((e.target as Element).closest('button')!)),
      )
      return actions.map((name) =>
        fill(
          [...document.querySelectorAll('button')].find(
            (b) => b.textContent === name,
          )!,
        ),
      )
    }, actions)
    for (const name of actions)
      await page.getByRole('button', { name, exact: true }).tap()
    expect(await page.evaluate(() => window.fills)).toEqual(rest)
  })
})

test.describe('state', () => {
  /** Mounts, or updates in place, a Button in `state`, its presses logged
   *  to `window.calls`. */
  const to = (page: Page, state: string) =>
    page.evaluate((state) => {
      const { ui, h, mount } = window.harness
      window.calls ??= []
      return mount(
        h(
          'main',
          null,
          h(
            ui.Button,
            {
              state: state as 'idle',
              pendingLabel: 'Sending invite',
              doneLabel: 'Sent',
              onClick: () => window.calls.push(['press']),
            },
            'Send',
          ),
        ),
      )
    }, state)
  const stateful = (page: Page) => to(page, 'idle')
  const send = (page: Page) => page.locator('main button')
  const width = (page: Page) =>
    send(page).evaluate((el) => el.getBoundingClientRect().width)

  test('pending keeps focus and the width through idle, pending and done, and swallows presses', async ({
    page,
  }) => {
    await stateful(page)
    const idle = await width(page)
    await send(page).focus()
    await to(page, 'pending')
    await expect(send(page)).toHaveAccessibleName('Sending invite')
    await expect(send(page)).toHaveAttribute('aria-busy', 'true')
    await expect(send(page)).toHaveAttribute('aria-disabled', 'true')
    await expect(send(page)).toBeFocused()
    expect(await width(page)).toBeCloseTo(idle, 0)
    await page.keyboard.press('Enter')
    // A pending button is aria-disabled, which Playwright waits out unforced.
    await send(page).click({ force: true })
    expect(await page.evaluate(() => window.calls)).toEqual([])
    // WebKit does not focus a button on a click.
    await send(page).focus()
    await to(page, 'done')
    await expect(send(page)).toHaveAccessibleName('Sent')
    await expect(send(page)).toBeFocused()
    expect(await width(page)).toBeCloseTo(idle, 0)
    await to(page, 'idle')
    expect(await width(page)).toBeCloseTo(idle, 0)
    await send(page).click()
    expect(await page.evaluate(() => window.calls)).toEqual([['press']])
  })

  test('a pending shorter than the delay never draws, and a shown one keeps its words until done, with aria-busy and the refused press at once', async ({
    page,
  }) => {
    await stateful(page)
    /** Runs in the page, so no round trip eats into the times: the words
     *  drawn and `aria-busy` at each step of a pending `ms` long. */
    const run = (ms: number) =>
      page.evaluate(async (ms) => {
        const { ui, h, mount } = window.harness
        const wait = (t: number) => new Promise((r) => setTimeout(r, t))
        const at = (state: string) =>
          mount(
            h(
              'main',
              null,
              h(
                ui.Button,
                {
                  state: state as 'idle',
                  pendingLabel: 'Sending invite',
                  doneLabel: 'Sent',
                  onClick: () => window.calls.push(['press']),
                },
                'Send',
              ),
            ),
          )
        const button = () => document.querySelector('main button')!
        const live = () => button().querySelector('.mc-button-row')!.textContent
        await at('idle')
        await at('pending')
        const started = performance.now()
        const during = {
          busy: button().getAttribute('aria-busy'),
          disabled: button().getAttribute('aria-disabled'),
        }
        await wait(ms)
        const before = live()
        const late = performance.now() - started
        ;(button() as HTMLElement).click()
        await at('done')
        const after = live()
        // The swap ends when the page shows the done words alone.
        const pressed = performance.now()
        while (live() !== 'Sent' && performance.now() - pressed < 5000)
          await wait(20)
        return {
          during,
          before,
          after,
          late,
          settled: live(),
          took: performance.now() - pressed,
        }
      }, ms)
    const quick = await run(50)
    expect(quick.during).toEqual({ busy: 'true', disabled: 'true' })
    // A crossing sits both words in one cell for its fade.
    expect(quick.before).toBe('Send')
    expect(quick.after).toContain('Sent')
    expect(quick.after).not.toContain('Sending')
    expect(await page.evaluate(() => window.calls)).toEqual([])
    // The pending words hold until 500ms after they are drawn, at about 800ms;
    // a run whose timer came later than that read past the hold, and is run
    // again.
    let slow = await run(450)
    for (let tries = 1; slow.late >= 700 && tries < 3; tries++)
      slow = await run(450)
    expect(slow.late).toBeLessThan(700)
    expect(slow.during).toEqual({ busy: 'true', disabled: 'true' })
    // Shown past the delay, the pending words stay until the minimum is up.
    for (const words of [slow.before, slow.after]) {
      expect(words).toContain('Sending invite')
      expect(words).not.toContain('Sent')
    }
    expect(slow.settled).toBe('Sent')
    // The words leave soon after the hold: well under the poll's bound.
    expect(slow.took).toBeLessThan(2500)
    expect(await page.evaluate(() => window.calls)).toEqual([])
  })

  test('the words fade and the icon blurs through a change, only fading under reduced motion, and land at once after a key', async ({
    page,
  }) => {
    await stateful(page)
    await stops(page, async () => {
      await hold(page)
      await to(page, 'pending')
      // The wait draws once it lasts the delay; `hold` pauses its fade.
      await expect
        .poll(() =>
          page.evaluate(() =>
            document
              .querySelector('main .mc-swap-fade')
              ?.getAnimations({ subtree: true })
              .some((a) => a.playState === 'paused'),
          ),
        )
        .toBe(true)
      await expectFadeOnly(send(page).locator('.mc-button-row .mc-swap-fade'))
      await release(page)
      await to(page, 'idle')
      // The shown wait holds its 500ms before the idle words return.
      await expect(send(page)).toHaveAccessibleName('Send')
      await landed(page)
    })
    await to(page, 'done')
    await expect
      .poll(() =>
        send(page).evaluate((el) =>
          el
            .querySelector('.mc-button-row .mc-swap-blur')!
            .getAnimations({ subtree: true })
            .some((a) => (a as CSSAnimation).animationName?.includes('blur')),
        ),
      )
      .toBe(true)
    await landed(page)
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    await send(page).focus()
    await page.keyboard.press('a')
    await to(page, 'idle')
    await expectInstant(
      send(page).locator('.mc-button-row:not(.mc-button-reserve)'),
    )
  })
})

test('softDisabled stays focusable, is described by its reason and ignores presses', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    return mount(
      h(
        'form',
        {
          onSubmit: (e: Event) => (e.preventDefault(), calls.push(['submit'])),
        },
        h(
          ui.Button,
          {
            type: 'submit',
            softDisabled: true,
            'aria-describedby': 'why',
            onClick: () => calls.push(['press']),
          },
          'Publish',
        ),
        h('p', { id: 'why' }, 'Keep a version of each field first.'),
      ),
    )
  })
  const publish = page.getByRole('button', { name: 'Publish' })
  await publish.focus()
  await expect(publish).toBeFocused()
  await expect(publish).toHaveAttribute('aria-disabled', 'true')
  await expect(publish).toHaveAccessibleDescription(
    'Keep a version of each field first.',
  )
  await page.keyboard.press('Enter')
  await publish.click({ force: true })
  // WebKit does not focus a button on a click.
  await publish.focus()
  await page.keyboard.press('Space')
  expect(await page.evaluate(() => window.calls)).toEqual([])
  await expect(publish).toBeFocused()
  expect(await publish.evaluate((el) => getComputedStyle(el).opacity)).toBe(
    '0.5',
  )
})

test('danger is Garnet as a solid on primary, an outline and ink on secondary, and ink on text', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        ...(['primary', 'secondary', 'text'] as const).map((variant) =>
          h(ui.Button, { variant, danger: true, key: variant }, variant),
        ),
      ),
    )
  })
  const look = (name: string) =>
    page.getByRole('button', { name }).evaluate((el) => {
      const s = getComputedStyle(el)
      return { fill: s.backgroundColor, line: s.borderTopColor, ink: s.color }
    })
  const risk = await page.evaluate(() => {
    const probe = document.createElement('div')
    probe.style.color = 'var(--mc-action-risk)'
    document.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  })
  expect((await look('primary')).fill).toBe(risk)
  expect((await look('secondary')).line).toBe(risk)
  expect((await look('secondary')).fill).toBe('rgba(0, 0, 0, 0)')
  expect((await look('text')).fill).toBe('rgba(0, 0, 0, 0)')
  expect((await look('text')).ink).toBe((await look('secondary')).ink)
})

test('an icon sits 1.25em beside the words, the padding on its side 0.25rem less', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.Button, { icon: h(ui.PlusIcon) }, 'New topic'),
        h(ui.Button, { iconEnd: h(ui.CheckIcon) }, 'Done'),
      ),
    )
  })
  const pad = (name: string) =>
    page.getByRole('button', { name }).evaluate((el) => {
      const s = getComputedStyle(el)
      const icon = el.querySelector('svg')!.getBoundingClientRect()
      return [
        s.paddingLeft,
        s.paddingRight,
        icon.width / parseFloat(s.fontSize),
      ]
    })
  expect(await pad('New topic')).toEqual(['12px', '16px', 1.25])
  expect(await pad('Done')).toEqual(['16px', '12px', 1.25])
})

test('a busy Button draws a spinner once the wait lasts, keeping its width, words and colour', async ({
  page,
}) => {
  const save = (busy: boolean) =>
    page.evaluate((busy) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h(
            ui.Button,
            { id: 'save', 'aria-busy': busy || undefined },
            'Save the protocol',
          ),
        ),
      )
    }, busy)
  await save(false)
  const button = page.locator('#save')
  const before = await button.evaluate((el) => ({
    width: el.getBoundingClientRect().width,
    color: getComputedStyle(el).color,
    background: getComputedStyle(el).backgroundColor,
  }))
  await save(true)
  // The spinner's fade and the label's step wait out --mc-delay-wait.
  expect(
    await button.evaluate((el) =>
      [
        getComputedStyle(el.querySelector('.mc-button-label')!),
        getComputedStyle(el, '::after'),
      ].map((style) => [style.animationName, style.animationDelay]),
    ),
  ).toEqual([
    ['mc-button-busy', '0.3s'],
    ['mc-turn, mc-appear', '0s, 0.3s'],
  ])
  const spinner = () =>
    button.evaluate((el) => Number(getComputedStyle(el, '::after').opacity))
  await expect.poll(spinner).toBe(1)
  await button.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  )
  await expect(button).toHaveText('Save the protocol')
  expect(
    await button.evaluate((el) => ({
      width: el.getBoundingClientRect().width,
      color: getComputedStyle(el).color,
      background: getComputedStyle(el).backgroundColor,
    })),
  ).toEqual(before)
})

test('a busy Button keeps its width in every variant, size and glyph, its label moving toward the inline start only where no end glyph is, and draws its spinner', async ({
  page,
}) => {
  const show = (busy: boolean) =>
    page.evaluate((busy) => {
      const { ui, h, mount } = window.harness
      const variants = ['primary', 'secondary', 'text', 'inverse'] as const
      const sizes = ['default', 'compact', 'large'] as const
      const glyphs = {
        none: {},
        icon: { icon: h(ui.CheckIcon) },
        iconEnd: { iconEnd: h(ui.CheckIcon) },
        both: { icon: h(ui.CheckIcon), iconEnd: h(ui.CheckIcon) },
      }
      const shown = busy || undefined
      return mount(
        h(
          'main',
          null,
          ['ltr', 'rtl'].map((dir) =>
            h(
              'div',
              { key: dir, dir },
              variants.flatMap((variant) =>
                sizes.flatMap((size) =>
                  Object.entries(glyphs).map(([glyph, props]) =>
                    h(
                      ui.Button,
                      {
                        key: `${variant} ${size} ${glyph}`,
                        variant,
                        size,
                        id: `${dir}-${variant}-${size}-${glyph}`,
                        'aria-busy': shown,
                        ...props,
                      },
                      'Save',
                    ),
                  ),
                ),
              ),
              (['secondary', 'text'] as const).map((variant) =>
                h(ui.IconButton, {
                  key: variant,
                  variant,
                  icon: h(ui.PinIcon),
                  label: 'Pin',
                  id: `${dir}-${variant}-icon-button`,
                  'aria-busy': shown,
                }),
              ),
              h(
                ui.Button,
                { href: '#more', id: `${dir}-link`, 'aria-busy': shown },
                'More',
              ),
            ),
          ),
        ),
      )
    }, busy)
  await show(false)
  const read = () =>
    page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll('main .mc-button')].map((el) => {
          const words = document.createRange()
          words.selectNodeContents(el)
          // The spinner draws at the end, in the end glyph's place, or over
          // an IconButton's glyph.
          const host =
            el.querySelector(
              el.classList.contains('mc-icon-button')
                ? '.mc-button-glyph'
                : '.mc-button-glyph-end',
            ) ?? el
          const spinner = getComputedStyle(host, '::after')
          return [
            el.id,
            {
              width: el.getBoundingClientRect().width,
              left: words.getBoundingClientRect().left,
              spinner: spinner.content !== 'none' && spinner.opacity === '1',
            },
          ]
        }),
      ),
    )
  const before = await read()
  await show(true)
  await landed(page)
  const after = await read()
  for (const [name, { width, left, spinner }] of Object.entries(before)) {
    expect(spinner, name).toBe(false)
    expect(after[name]!.spinner, name).toBe(true)
    expect(after[name]!.width, name).toBe(width)
    const shift = after[name]!.left - left
    const moves = !/iconEnd|both|icon-button/.test(name)
    expect(shift, name).toBeCloseTo(
      moves ? (name.startsWith('rtl') ? 8 : -8) : 0,
      // WebKit lays text out on a 1/64px grid.
      1,
    )
  }
})

test('a busy Button ignores a press and keeps focus, and as a submit button sends no submit', async ({
  page,
}) => {
  const save = (busy: boolean | 'false') =>
    page.evaluate((busy) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      return mount(
        h(
          'form',
          {
            onSubmit: (event: Event) => {
              event.preventDefault()
              window.calls.push(['submit'])
            },
          },
          h(
            ui.Button,
            {
              type: 'submit',
              'aria-busy': busy || undefined,
              onClick: () => window.calls.push(['press']),
            },
            'Save',
          ),
        ),
      )
    }, busy)
  const button = page.getByRole('button', { name: 'Save' })
  await save(true)
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  // A busy button is aria-disabled, which Playwright waits out unforced.
  await button.click({ force: true })
  // WebKit does not focus a button on a click.
  await button.focus()
  await page.keyboard.press('Enter')
  await expect(button).toBeFocused()
  expect(await page.evaluate(() => window.calls)).toEqual([])
  // `aria-busy="false"` is not busy: no label box, and the press goes.
  await save('false')
  await expect(button).not.toHaveAttribute('aria-disabled', 'true')
  await expect(button.locator('.mc-button-label')).toHaveCount(0)
  await button.click()
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['press'],
    ['submit'],
  ])
})

test('a Button pending through `state` draws its own spinner, not the busy one', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.Button,
          {
            id: 'send',
            state: 'pending',
            pendingLabel: 'Sending',
            doneLabel: 'Sent',
          },
          'Send',
        ),
      ),
    )
  })
  const send = page.locator('#send')
  await expect(send).toHaveAttribute('aria-busy', 'true')
  expect(
    await send.evaluate((el) => getComputedStyle(el, '::after').content),
  ).toBe('none')
})
