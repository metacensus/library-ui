import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'

const CONTROLS = 40
const TOP = 'mc-sticky-bar-top'
const BOTTOM = 'mc-sticky-bar-bottom'

/** Mounts a link, a top bar of six steps, 40 controls, a bottom bar of three
 *  actions and a link, on a page the document scrolls. */
async function mount(
  page: Page,
  opts: { display?: boolean; create?: boolean } = {},
) {
  await page.evaluate(
    ({ display, create, count }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const kinds = ['Input', 'Select', 'Textarea', 'Button'] as const
      const field = (i: number, control: ReturnType<typeof h>) =>
        h(ui.Field, {
          key: i,
          children: [h(ui.Label, { key: 'label' }, `Control ${i}`), control],
        })
      const control = (i: number) => {
        switch (kinds[i % 4]) {
          case 'Input':
            return field(i, h(ui.Input))
          case 'Select':
            return field(
              i,
              h(
                ui.Select,
                null,
                h('option', null, 'One'),
                h('option', null, 'Two'),
              ),
            )
          case 'Textarea':
            return field(i, h(ui.Textarea))
          default:
            return h(
              ui.Button,
              { key: i, variant: 'secondary' },
              `Control ${i}`,
            )
        }
      }
      const Toaster = () => {
        window.toast = ui.useToast()
        return null
      }
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Application'),
          h('a', { href: '#before' }, 'Before'),
          h(
            'div',
            null,
            h(
              ui.StickyBar,
              null,
              h(
                'nav',
                { 'aria-label': 'Steps' },
                ...['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((s) =>
                  h(ui.Button, { key: s, variant: 'secondary' }, `Step ${s}`),
                ),
              ),
            ),
            h(
              'section',
              {
                'aria-label': 'Controls',
                style: { paddingBlock: '0.5rem' },
              },
              ...Array.from({ length: count }, (_, i) => control(i)),
            ),
            h(
              ui.StickyBar,
              { side: 'bottom', children: null },
              h(ui.Button, { variant: 'secondary' }, 'Back'),
              h(ui.Button, { variant: 'secondary' }, 'Save draft'),
              h(ui.Button, null, 'Next'),
            ),
          ),
          h('a', { href: '#after' }, 'After'),
          display && h(ui.DisplayControls),
          display &&
            h(ui.CiteThisPage, {
              citation: {
                title: 'A page',
                authors: ['Doe, Jane'],
                date: '2026-11-10',
                publisher: 'MetaCensus',
                url: 'https://metacensus.org/c/abc',
              },
              risHref: '/a.ris',
              bibHref: '/a.bib',
            }),
          create && h(ui.CreateButton, { label: 'New', href: '/new' }),
          display && h(ui.ToastProvider, null, h(Toaster)),
        ),
      )
    },
    { ...opts, count: CONTROLS },
  )
  if (opts.display)
    await page.evaluate(() => window.toast.show({ id: 'lift', title: 'Saved' }))
  // The bars publish their heights once the observer first reports.
  await page.waitForFunction(() =>
    ['top', 'bottom'].every((side) =>
      document.documentElement.style.getPropertyValue(
        `--mc-sticky-bar-${side}`,
      ),
    ),
  )
}

const bars = (page: Page) =>
  page.evaluate(
    ({ t, b }) => {
      const rect = (c: string) => {
        const r = document.querySelector(`.${c}`)!.getBoundingClientRect()
        return { top: r.top, bottom: r.bottom }
      }
      return { top: rect(t), bottom: rect(b) }
    },
    { t: TOP, b: BOTTOM },
  )

/** The focused element, its ring-grown box, whether it sits in a bar, and the
 *  page's scroll. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const a = document.activeElement!
    const r = a.getBoundingClientRect()
    return {
      text:
        a === document.body
          ? 'body'
          : (a as HTMLInputElement).labels?.[0]?.textContent ||
            a.textContent ||
            a.getAttribute('aria-label') ||
            a.tagName,
      top: r.top - 4,
      bottom: r.bottom + 4,
      inBar: !!a.closest('.mc-sticky-bar'),
      y: scrollY,
    }
  })

const viewports = [
  { width: 375, height: 812 },
  { width: 1280, height: 800 },
]

for (const viewport of viewports)
  test.describe(`${viewport.width}px`, () => {
    test.beforeEach(({ page }) => page.setViewportSize(viewport))

    test('Tab and Shift+Tab walk every control and none sits under a bar, and a bar scrolls nothing', async ({
      page,
      browserName,
    }) => {
      await mount(page)
      const forward = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
      const back = browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab'
      const seen = new Set<string>()
      const total = 1 + 6 + CONTROLS + 3 + 1
      await page.getByRole('link', { name: 'Before' }).focus()
      for (const key of [forward, back])
        for (let i = 0; i < total; i++) {
          const y = await page.evaluate(() => scrollY)
          await page.keyboard.press(key)
          const got = await focused(page)
          // Past either end, focus leaves the page.
          if (got.text === 'body') continue
          seen.add(got.text)
          // The links outside the bars' parent are never under them.
          if (got.text === 'Before' || got.text === 'After') continue
          if (got.inBar) {
            expect(got.y, `${key} to ${got.text} scrolled`).toBe(y)
            continue
          }
          const { top, bottom } = await bars(page)
          for (const [name, bar] of [
            ['top', top],
            ['bottom', bottom],
          ] as const)
            expect(
              got.top < bar.bottom - 1 && got.bottom > bar.top + 1,
              `${got.text} under the ${name} bar`,
            ).toBe(false)
        }
      // The walk visited every control; only the page's exit, 'body', is left out.
      const expected = [
        'Before',
        ...['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map(
          (n) => `Step ${n}`,
        ),
        ...Array.from({ length: CONTROLS }, (_, i) => `Control ${i}`),
        'Back',
        'Save draft',
        'Next',
        'After',
      ]
      expect([...seen].sort()).toEqual(expected.sort())
    })

    test('a control half under a bar is scrolled clear by the Tab that reaches it', async ({
      page,
      browserName,
    }) => {
      await mount(page)
      const forward = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
      const back = browserName === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab'
      const controls = page.locator(
        'section :is(input, select, textarea, button)',
      )
      const count = await controls.count()
      expect(count).toBe(CONTROLS)
      for (let i = 1; i < count - 1; i += 5)
        for (const [key, from, edge] of [
          [forward, i - 1, 'bottom'],
          [back, i + 1, 'top'],
        ] as const) {
          const target = controls.nth(i)
          await controls
            .nth(from)
            .evaluate((el) =>
              (el as HTMLElement).focus({ preventScroll: true }),
            )
          // Scroll so the target's middle sits on the bar's edge.
          await target.evaluate((el, edge) => {
            const bar = document
              .querySelector(
                edge === 'bottom'
                  ? '.mc-sticky-bar-bottom'
                  : '.mc-sticky-bar-top',
              )!
              .getBoundingClientRect()
            const box = el.getBoundingClientRect()
            scrollBy(
              0,
              box.top +
                box.height / 2 -
                (edge === 'bottom' ? bar.top : bar.bottom),
            )
          }, edge)
          await page.keyboard.press(key)
          await expect(target).toBeFocused()
          const got = await focused(page)
          const { top, bottom } = await bars(page)
          expect(
            got.top,
            `control ${i} under the top bar`,
          ).toBeGreaterThanOrEqual(top.bottom - 1)
          expect(
            got.bottom,
            `control ${i} under the bottom bar`,
          ).toBeLessThanOrEqual(bottom.top + 1)
        }
    })

    test('each variable is its bar height, and the top bar wraps at a phone width', async ({
      page,
    }) => {
      await mount(page)
      const got = await page.evaluate(() => {
        const read = (side: string) => ({
          variable: document.documentElement.style.getPropertyValue(
            `--mc-sticky-bar-${side}`,
          ),
          height: (
            document.querySelector(`.mc-sticky-bar-${side}`) as HTMLElement
          ).offsetHeight,
        })
        return { top: read('top'), bottom: read('bottom') }
      })
      expect(parseFloat(got.top.variable)).toBeCloseTo(got.top.height, 0)
      expect(parseFloat(got.bottom.variable)).toBeCloseTo(got.bottom.height, 0)
      const height = (await page.locator(`.${TOP}`).boundingBox())!.height
      expect(height > 100).toBe(viewport.width === 375)
    })

    test('a click in a bar keeps the scroll padding, and keyboard focus there drops it', async ({
      page,
      browserName,
    }) => {
      await mount(page)
      const padding = () =>
        page.evaluate(() =>
          parseFloat(
            getComputedStyle(document.documentElement).scrollPaddingTop,
          ),
        )
      const bar = await page.evaluate(() =>
        parseFloat(
          document.documentElement.style.getPropertyValue(
            '--mc-sticky-bar-top',
          ),
        ),
      )
      await page.getByRole('button', { name: 'Step One' }).click()
      // The padding is the bar's height and 0.25rem of room for the ring.
      expect(await padding()).toBeCloseTo(bar + 4, 0)
      await page.getByRole('link', { name: 'Before' }).focus()
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
      await expect(page.getByRole('button', { name: 'Step One' })).toBeFocused()
      expect(await padding()).toBe(0)
    })

    test('no control in a bar enters the strip facing the content', async ({
      page,
    }) => {
      await mount(page)
      const got = await page.evaluate(() => {
        const edge = (c: string) =>
          document.querySelector(`.${c}`)!.getBoundingClientRect()
        const t = edge('mc-sticky-bar-top')
        const b = edge('mc-sticky-bar-bottom')
        const gap = (c: string, f: (r: DOMRect) => number) =>
          Math.min(
            ...[...document.querySelectorAll(`.${c} button`)].map((el) =>
              f(el.getBoundingClientRect()),
            ),
          )
        return {
          top: gap('mc-sticky-bar-top', (r) => t.bottom - r.bottom),
          bottom: gap('mc-sticky-bar-bottom', (r) => r.top - b.top),
        }
      })
      expect(got.top).toBeGreaterThanOrEqual(24)
      expect(got.bottom).toBeGreaterThanOrEqual(24)
    })
  })

test('walking the controls of a bar mid-page scrolls nothing', async ({
  page,
  browserName,
}) => {
  await mount(page)
  const forward = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.evaluate(() => scrollTo(0, 1000))
  for (const [bar, first, count] of [
    [TOP, 'Step One', 5],
    [BOTTOM, 'Back', 2],
  ] as const) {
    await page.locator(`.${bar}`).getByRole('button', { name: first }).focus()
    const y = await page.evaluate(() => scrollY)
    for (let i = 0; i < count; i++) {
      await page.keyboard.press(forward)
      expect(await page.evaluate(() => scrollY)).toBe(y)
    }
  }
})

test('unmounting removes both variables', async ({ page }) => {
  await mount(page)
  const read = () =>
    page.evaluate(() => [
      document.documentElement.style.getPropertyValue('--mc-sticky-bar-top'),
      document.documentElement.style.getPropertyValue('--mc-sticky-bar-bottom'),
    ])
  expect((await read()).every(Boolean)).toBe(true)
  await page.evaluate(() => window.harness.mount(null))
  // React commits the unmount, and runs the bars' cleanup, on its own time.
  await expect.poll(read).toEqual(['', ''])
})

test('the steps of a nav in a bar do not touch', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page)
  const boxes = await page
    .locator('.mc-sticky-bar-top nav button')
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect()
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
      }),
    )
  expect(boxes).toHaveLength(6)
  for (const [i, a] of boxes.entries())
    for (const b of boxes.slice(i + 1)) {
      const apartX = Math.max(b.left - a.right, a.left - b.right)
      const apartY = Math.max(b.top - a.bottom, a.top - b.bottom)
      expect(Math.max(apartX, apartY)).toBeGreaterThanOrEqual(11)
    }
})

for (const [name, surface] of [
  ['DisplayControls', '.mc-display'],
  ['CiteThisPage', '.mc-cite'],
  ['CreateButton', '.mc-create-button-action'],
  ['a toast', '.mc-toast'],
] as const)
  test(`${name} rises above the bottom bar`, async ({ page }) => {
    // A CreateButton docks to the corner only below 48rem.
    await page.setViewportSize(
      surface === '.mc-create-button-action'
        ? { width: 375, height: 812 }
        : { width: 1280, height: 800 },
    )
    // A CreateButton lifts the toasts on its own, so only its case mounts one.
    await mount(page, {
      display: true,
      create: surface === '.mc-create-button-action',
    })
    await page.evaluate(() => scrollTo(0, 400))
    await expect(page.locator(surface)).toBeVisible()
    const got = await page.evaluate((surface) => {
      return {
        float: document.querySelector(surface)!.getBoundingClientRect().bottom,
        bar: document
          .querySelector('.mc-sticky-bar-bottom')!
          .getBoundingClientRect().top,
      }
    }, surface)
    expect(got.float).toBeLessThanOrEqual(got.bar)
  })

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds no violation in ${scheme}`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await mount(page)
      const results = await new AxeBuilder({ page }).analyze()
      expect(results.violations).toEqual([])
    },
  )

test.describe('the action row', () => {
  /** A form taller than the viewport, its action row in a bottom bar. */
  const form = (page: Page) =>
    page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('div', { style: { height: '150vh' } }),
          h(ui.StickyBar, {
            side: 'bottom',
            destructiveAction: h(
              ui.Button,
              { variant: 'secondary', danger: true },
              'Discard',
            ),
            secondaryActions: h(ui.Button, { variant: 'text' }, 'Back'),
            actionStatus: h(ui.StatusLine, {
              state: 'done',
              children: 'Saved.',
            }),
            action: h(ui.Button, null, 'Next'),
          }),
        ),
      )
    })

  test('lays out the destructive action apart at the start, then the secondary, the status and the primary at the end', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await form(page)
    const bar = page.locator('.mc-sticky-bar-bottom')
    const x = async (name: string) =>
      (await bar.getByText(name, { exact: true }).boundingBox())!.x
    const [discard, back, saved, next] = await Promise.all(
      ['Discard', 'Back', 'Saved.', 'Next'].map(x),
    )
    expect(discard).toBeLessThan(back!)
    expect(back).toBeLessThan(saved!)
    expect(saved).toBeLessThan(next!)
    expect(back! - discard!).toBeGreaterThan(400)
  })

  test('while stuck it carries data-stuck and its shadow fades in, opacity only; at its rest it lies flat', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await form(page)
    const bar = page.locator('.mc-sticky-bar-bottom')
    await expect(bar).toHaveAttribute('data-stuck')
    const shadow = () =>
      bar.evaluate((el) => getComputedStyle(el, '::after').opacity)
    await expect.poll(shadow).toBe('1')
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await expect(bar).not.toHaveAttribute('data-stuck')
    await expect.poll(shadow).toBe('0')
  })
})
