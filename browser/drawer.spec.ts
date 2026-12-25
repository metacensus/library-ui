import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expectFloats } from './rules/floats'
import { sampler } from './origins'
import { corpus, sha256 } from './targets.js'

const edition = {
  url: '/corpus/edition-1.pdf',
  sha256: sha256(readFileSync(join(corpus, 'edition-1.pdf'))),
}

type Opts = {
  open: boolean
  title?: string
  label?: string
  side?: 'start' | 'end'
}

/** Mounts a page with an opener and a Drawer, holding two inputs, whose
 *  `onClose` is logged and closes it, as a parent would. */
async function show(page: Page, opts: Opts) {
  await page.evaluate((opts) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (open: boolean) =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Page'),
          h('button', { id: 'opener', onClick: () => render(true) }, 'Open'),
          h(
            ui.Drawer,
            {
              ...opts,
              open,
              onClose: () => {
                window.calls.push(['close'])
                void render(false)
              },
            } as never,
            h('input', { id: 'first', 'aria-label': 'First' }),
            h('input', { id: 'last', 'aria-label': 'Last' }),
          ),
        ),
      )
    ;(window as unknown as { rerender: typeof render }).rerender = render
    return render(opts.open)
  }, opts)
}

const calls = (page: Page) => page.evaluate(() => window.calls.length)
const dialog = (page: Page) => page.getByRole('dialog')
const panel = (page: Page) => page.locator('.mc-drawer')
const close = (page: Page) => page.getByRole('button', { name: 'Close' })

/** Opens it, and waits for its slide or fade to end. It starts a frame or more
 *  after the dialog shows, so `getAnimations()` read then can be empty. */
async function opened(page: Page, opts: Omit<Opts, 'open'>) {
  await page.evaluate(() => {
    const w = window as unknown as { slid: Promise<void> }
    w.slid = new Promise((resolve) =>
      document.addEventListener('animationend', (e) => {
        if (e.animationName.startsWith('mc-drawer-')) resolve()
      }),
    )
  })
  await show(page, { open: true, ...opts })
  await page.evaluate(() => (window as unknown as { slid: Promise<void> }).slid)
}

/** The panel's edges against the viewport's, which excludes a scrollbar. */
const edges = (page: Page) =>
  panel(page).evaluate((el) => {
    const box = el.getBoundingClientRect()
    const { clientWidth, clientHeight } = document.documentElement
    return {
      left: Math.round(box.left),
      right: Math.round(clientWidth - box.right),
      top: Math.round(box.top),
      bottom: Math.round(clientHeight - box.bottom),
      width: box.width,
      viewport: clientWidth,
    }
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

for (const motion of ['no-preference', 'reduce'] as const)
  test.describe(`under ${motion} motion`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion })
    })

    test('it opens from the opener, and Escape closes it and returns focus', async ({
      page,
    }) => {
      await show(page, { open: false, title: 'Person' })
      await expect(dialog(page)).toHaveCount(0)
      await page.locator('#opener').focus()
      await page.keyboard.press('Enter')
      await expect(page.getByRole('dialog', { name: 'Person' })).toBeVisible()
      await expect(close(page)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toHaveCount(0)
      await expect(page.locator('#opener')).toBeFocused()
      await expect.poll(() => calls(page)).toBe(1)
    })

    test('the page behind stays interactive and readable', async ({ page }) => {
      await opened(page, { title: 'Person' })
      await expect(page.getByRole('heading', { name: 'Page' })).toBeVisible()
      await expect(page.locator('main')).not.toHaveAttribute('aria-hidden')
      await page.locator('#opener').focus()
      await expect(page.locator('#opener')).toBeFocused()
      await page.locator('#last').focus()
      await page.keyboard.press('Tab')
      await expect(page.locator('#opener')).not.toBeFocused()
      await expect(dialog(page)).toBeVisible()
      expect(await calls(page)).toBe(0)
    })

    test('the close control closes it once and returns focus', async ({
      page,
    }) => {
      await show(page, { open: false, label: 'Person' })
      await page.locator('#opener').focus()
      await page.keyboard.press('Enter')
      await expect(close(page)).toBeFocused()
      await page.evaluate(() =>
        Promise.all(
          (document.querySelector('.mc-drawer')?.getAnimations() ?? []).map(
            (a) => a.finished,
          ),
        ),
      )
      await close(page).click()
      await expect(dialog(page)).toHaveCount(0)
      await expect.poll(() => calls(page)).toBe(1)
      await expect(page.locator('#opener')).toBeFocused()
    })

    test('a press outside does not close it; the page takes it', async ({
      page,
    }) => {
      await opened(page, { title: 'Person' })
      await page.locator('#opener').click()
      await page.mouse.click(2, 2)
      await expect(dialog(page)).toBeVisible()
      expect(await calls(page)).toBe(0)
    })

    test('it is 480px wide, and no wider than a narrow screen', async ({
      page,
    }) => {
      await opened(page, { title: 'Person' })
      expect((await edges(page)).width).toBe(480)
      await page.setViewportSize({ width: 320, height: 480 })
      const at = await edges(page)
      expect(at.width).toBe(at.viewport)
      expect(at.right).toBe(0)
    })
  })

test('parent closing it does not call onClose', async ({ page }) => {
  await opened(page, { title: 'Person' })
  await page.evaluate(() =>
    (window as unknown as { rerender: (o: boolean) => Promise<void> }).rerender(
      false,
    ),
  )
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => calls(page)).toBe(0)
})

for (const dir of ['ltr', 'rtl'] as const)
  for (const side of ['start', 'end'] as const)
    test(`side ${side} in ${dir} meets its edge, full height`, async ({
      page,
    }) => {
      await page.evaluate((d) => (document.documentElement.dir = d), dir)
      await opened(page, { title: 'Person', side })
      const right = (side === 'end') === (dir === 'ltr')
      const at = await edges(page)
      expect(right ? at.right : at.left).toBe(0)
      expect(right ? at.left : at.right).toBeGreaterThan(0)
      expect([at.top, at.bottom]).toEqual([0, 0])
    })

test('it slides in over 220ms, fades under reduced motion, and fades with `still`', async ({
  page,
}) => {
  await page.evaluate(() =>
    document.addEventListener('animationstart', (e) =>
      window.calls.push([e.animationName]),
    ),
  )
  const animations = () => page.evaluate(() => (window.calls = []))
  const started = () => page.evaluate(() => window.calls.flat())
  await animations()
  await show(page, { open: true, title: 'Person' })
  await expect.poll(started).toContain('mc-drawer-in')
  expect(
    await panel(page).evaluate((el) => getComputedStyle(el).animationDuration),
  ).toBe('0.22s')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await animations()
  await show(page, { open: true, title: 'Person' })
  await expect.poll(started).toEqual(['mc-drawer-fade'])
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)

  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => document.documentElement.classList.add('still'))
  await animations()
  await show(page, { open: true, title: 'Person' })
  await expect.poll(started).toEqual(['mc-drawer-fade'])
  expect((await edges(page)).right).toBe(0)
})

for (const [motion, out] of [
  ['no-preference', 'mc-drawer-out'],
  ['reduce', 'mc-drawer-fade-out'],
  ['still', 'mc-drawer-fade-out'],
] as const)
  test(`closing, it plays ${out} inert, focus and onClose already done, and a reopen takes it back (${motion})`, async ({
    page,
  }) => {
    if (motion === 'reduce')
      await page.emulateMedia({ reducedMotion: 'reduce' })
    if (motion === 'still')
      await page.evaluate(() => document.documentElement.classList.add('still'))
    await page.addStyleTag({
      content:
        '.mc-drawer[data-exiting] { animation-duration: 30s !important }',
    })
    await show(page, { open: false, title: 'Person' })
    // WebKit focuses no button on a click, so the opener is pressed by key.
    await page.locator('#opener').focus()
    await page.keyboard.press('Enter')
    await expect(close(page)).toBeFocused()
    await page.keyboard.press('Escape')
    const exiting = page.locator('.mc-drawer[data-exiting][inert]')
    await expect(exiting).toHaveCount(1)
    await expect(page.locator('#opener')).toBeFocused()
    expect(await calls(page)).toBe(1)
    expect(
      await exiting.evaluate((el) => getComputedStyle(el).animationName),
    ).toBe(out)

    await page.keyboard.press('Enter')
    await expect(page.locator('.mc-drawer:not([data-exiting])')).toHaveCount(1)
    await expect(close(page)).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(exiting).toHaveCount(1)
    await exiting.evaluate((el) =>
      el.getAnimations().forEach((a) => a.finish()),
    )
    await expect(panel(page)).toHaveCount(0)
    await expect(page.locator('#opener')).toBeFocused()
  })

test('one drawer replacing another returns focus to the first opener', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const render = (which: string | null): Promise<void> =>
      mount(
        h(
          'main',
          null,
          h('button', { id: 'opener', onClick: () => render('a') }, 'Open'),
          which !== null &&
            h(ui.Drawer, {
              key: which,
              open: true,
              onClose: () => void render(null),
              title: which,
            }),
        ),
      )
    ;(window as unknown as { swap: typeof render }).swap = render
    return render(null)
  })
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'a' })).toBeVisible()
  await page.evaluate(() =>
    (window as unknown as { swap: (w: string) => Promise<void> }).swap('b'),
  )
  await expect(page.getByRole('dialog', { name: 'b' })).toBeVisible()
  await expect(close(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.locator('#opener')).toBeFocused()
})

test('a menu opened inside it paints above it, and Escape closes the menu first', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        ui.Drawer,
        { open: true, onClose() {}, title: 'Person' },
        h(ui.Menu, { trigger: 'Actions', items: [{ id: 'a', label: 'A' }] }),
      ),
    )
  })
  await page.getByRole('button', { name: 'Actions' }).click()
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  expect(
    await menu.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const top = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      )
      return el.contains(top)
    }),
  ).toBe(true)
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(dialog(page)).toBeVisible()
})

test('a reader inside it loads each time it opens on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.evaluate((source) => {
    const { ui, pdf, h, mount } = window.harness
    pdf.configurePdf({ assets: '/pdf-assets/' })
    const render = (open: boolean): Promise<void> =>
      mount(
        h(
          'main',
          null,
          h('button', { id: 'opener', onClick: () => render(true) }, 'Open'),
          h(
            ui.Drawer,
            { open, onClose: () => void render(false), title: 'Paper' },
            h(
              'div',
              { style: { display: 'grid', height: '400px' } },
              h(pdf.PdfReader, { source, marks: [] }),
            ),
          ),
        ),
      )
    return render(false)
  }, edition)
  for (const pass of [1, 2]) {
    await page.locator('#opener').click()
    await expect(dialog(page), `pass ${pass}`).toBeVisible()
    await expect(
      dialog(page).locator('.mc-pdf-slot canvas').first(),
      `pass ${pass}`,
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toHaveCount(0)
  }
})

for (const scheme of ['light', 'dark'] as const)
  for (const naming of [{ title: 'Person' }, { label: 'Person' }])
    test(`it passes axe open in ${scheme}, named by ${Object.keys(naming)[0]}`, async ({
      page,
    }) => {
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await opened(page, naming)
      expect(
        (await new AxeBuilder({ page }).include('.mc-drawer').analyze())
          .violations,
      ).toEqual([])
    })

for (const scheme of ['light', 'dark'] as const)
  for (const side of ['start', 'end'] as const)
    test(`its ${side} panel floats on the float tokens in ${scheme}`, async ({
      page,
    }) => {
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await opened(page, { title: 'Person', side })
      await expectFloats(panel(page), scheme)
    })

/** Mounts a Drawer inside a size container under a stacking context, beside a
 *  sticky bar, with the page's four corner controls. */
const placed = (page: Page, side: 'start' | 'end', wrap: object) =>
  page.evaluate(
    ({ side, wrap }) => {
      const { ui, h, mount } = window.harness
      const render = (open: boolean): Promise<void> =>
        mount(
          h(
            'div',
            { style: { position: 'relative', zIndex: 0 } },
            h('header', { className: 'mc-page-header' }, 'Bar'),
            h(
              'div',
              { className: 'mc-card', style: wrap },
              h(
                'button',
                { id: 'opener', onClick: () => render(true) },
                'Open',
              ),
              h(ui.Drawer, {
                open,
                side,
                title: 'Person',
                onClose: () => void render(false),
              }),
            ),
            h(ui.CreateButton, { label: 'Add', onPress() {} }),
            h(ui.KeyControl, { state: 'ready' }),
            h(ui.CiteThisPage, {
              citation: {
                title: 'A',
                authors: ['Doe, Jane'],
                date: '2026-11-10',
                publisher: 'MetaCensus',
                url: 'https://metacensus.org/c/a',
              },
              risHref: '/a.ris',
              bibHref: '/a.bib',
            }),
            h(ui.DisplayControls),
          ),
        )
      return render(false)
    },
    { side, wrap },
  )

const corners = {
  create: '.mc-create-button-action',
  key: '.mc-key-control-trigger',
  cite: '.mc-cite',
  display: '.mc-display',
}

/** Whether the control's center hits the control. */
const hit = (page: Page, selector: string) =>
  page.evaluate((s) => {
    const el = document.querySelector(s)
    if (!el) return false
    const box = el.getBoundingClientRect()
    const top = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2,
    )
    return !!top && el.contains(top)
  }, selector)

const names = {
  create: 'Add',
  key: /key set up/i,
  cite: 'Cite this page',
  display: 'Display',
}

for (const [name, wrap] of [
  ['a size container', { containerType: 'inline-size' }],
  ['a transform', { transform: 'translateX(0)' }],
  ['layout containment', { contain: 'layout' }],
] as const)
  for (const side of ['start', 'end'] as const)
    test(`its ${side} panel sits against the viewport inside ${name}, above a bar`, async ({
      page,
    }) => {
      await placed(page, side, wrap)
      await page.locator('#opener').click()
      await expect(dialog(page)).toBeVisible()
      await expect(panel(page).locator('xpath=..')).toHaveJSProperty(
        'tagName',
        'BODY',
      )
      await page.evaluate(() =>
        Promise.all(
          (document.querySelector('.mc-drawer')?.getAnimations() ?? []).map(
            (a) => a.finished,
          ),
        ),
      )
      const e = await edges(page)
      expect(e.width).toBe(480)
      expect(e.top).toBe(0)
      expect(e.bottom).toBe(0)
      expect(side === 'start' ? e.left : e.right).toBe(0)
      for (const y of [1, 300])
        expect(
          await panel(page).evaluate((el, y) => {
            const box = el.getBoundingClientRect()
            return el.contains(
              document.elementFromPoint(box.x + box.width / 2, y),
            )
          }, y),
        ).toBe(true)
    })

const covered = (side: 'start' | 'end', wide: boolean) =>
  wide
    ? side === 'end'
      ? ['create', 'key', 'cite']
      : ['display']
    : ['create', 'key', 'cite', 'display']

for (const wide of [true, false])
  for (const side of ['start', 'end'] as const)
    test(`an open ${side} drawer hides the corner controls it covers at ${wide ? 1280 : 375}px, and they return`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: wide ? 1280 : 375, height: 800 })
      await placed(page, side, {})
      const hidden = covered(side, wide)
      for (const [key, selector] of Object.entries(corners)) {
        await expect(page.locator(selector).first()).toBeVisible()
        await expect(
          page.getByRole('button', { name: names[key as keyof typeof names] }),
          key,
        ).toHaveCount(1)
      }
      await page.locator('#opener').click()
      await expect(dialog(page)).toBeVisible()
      for (const [key, selector] of Object.entries(corners)) {
        const control = page.locator(selector).first()
        if (hidden.includes(key)) {
          await expect(control, key).toBeHidden()
          expect(await hit(page, selector), key).toBe(false)
          await expect(
            page.getByRole('button', {
              name: names[key as keyof typeof names],
            }),
            key,
          ).toHaveCount(0)
        } else await expect(control, key).toBeVisible()
      }
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press(i < 4 ? 'Tab' : 'Shift+Tab')
        for (const key of hidden)
          expect(
            await page.evaluate(
              (s) => !!document.activeElement?.closest(s),
              corners[key as keyof typeof corners],
            ),
            key,
          ).toBe(false)
      }
      await close(page).click()
      await expect(dialog(page)).toHaveCount(0)
      for (const selector of Object.values(corners))
        await expect(page.locator(selector).first()).toBeVisible()
    })

for (const wide of [true, false])
  test(`a corner control inside an open drawer stays visible at ${wide ? 1280 : 375}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: wide ? 1280 : 375, height: 800 })
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          ui.Drawer,
          { open: true, onClose() {}, title: 'Person' },
          h(ui.CreateButton, { label: 'Add', onPress() {} }),
        ),
      )
    })
    await expect(dialog(page)).toBeVisible()
    await expect(
      dialog(page).getByRole('button', { name: 'Add' }),
    ).toBeVisible()
  })

/** A page whose popover holds a button that opens a Drawer. */
const fromPopover = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const render = (open: boolean): Promise<void> =>
      mount(
        h(
          'main',
          null,
          h(ui.Popover, {
            trigger: 'Actions',
            children: (closePopover: () => void) =>
              h(
                'button',
                {
                  onClick: () => {
                    closePopover()
                    void render(true)
                  },
                },
                'Details',
              ),
          }),
          h(ui.Drawer, {
            open,
            title: 'Person',
            onClose: () => void render(false),
          }),
        ),
      )
    return render(false)
  })

test('a Drawer opened from a popover closes it, and closing the Drawer focuses the popover trigger', async ({
  page,
}) => {
  await fromPopover(page)
  await page.getByRole('button', { name: 'Actions' }).click()
  await page.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByRole('dialog', { name: 'Person' })).toBeVisible()
  await expect(page.locator('.mc-popover-surface')).toHaveCount(0)
  await expect(close(page)).toBeFocused()
  await close(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
})

test('a Drawer open at load has focus on its close control once hydrated', async ({
  page,
}) => {
  await page.goto(`${sampler}/drawer/`)
  await expect(page.locator('body > .mc-drawer')).toBeVisible()
  await expect(
    page.getByRole('dialog', { name: 'Open at load' }).getByRole('button'),
  ).toBeFocused()
})

test('under StrictMode a Drawer mounted open returns focus to the button that opened it', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const strict = Symbol.for('react.strict_mode') as never
    const render = (open: boolean): Promise<void> =>
      mount(
        h(
          strict,
          null,
          h(
            'button',
            { id: 'opener', onClick: () => void render(true) },
            'Open',
          ),
          open &&
            h(ui.Drawer, {
              open: true,
              title: 'Person',
              onClose: () => void render(false),
            }),
        ),
      )
    return render(false)
  })
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await expect(close(page)).toBeFocused()
  await close(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.locator('#opener')).toBeFocused()
})
