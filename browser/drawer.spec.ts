import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expectFloats } from './rules/floats'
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

/** Opens it, and waits for its slide to end. The slide starts a frame or more
 *  after the dialog shows, so `getAnimations()` read then can be empty. */
async function opened(page: Page, opts: Omit<Opts, 'open'>) {
  await page.evaluate(() => {
    const w = window as unknown as { slid: Promise<void> }
    w.slid = new Promise((resolve) =>
      document.addEventListener('animationend', (e) => {
        if (e.animationName === 'mc-drawer-in') resolve()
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

test('focus is trapped inside it', async ({ page }) => {
  await opened(page, { title: 'Person' })
  // React Aria moves Tab itself while it holds focus, in WebKit too.
  await page.locator('#last').focus()
  await page.keyboard.press('Tab')
  await expect(close(page)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('#last')).toBeFocused()
  await page.locator('#opener').focus()
  await expect(page.locator('#opener')).not.toBeFocused()
})

test('the close control closes it once', async ({ page }) => {
  await opened(page, { label: 'Person' })
  await close(page).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => calls(page)).toBe(1)
})

test('a press on the backdrop closes it; a drag out from inside does not', async ({
  page,
}) => {
  await opened(page, { title: 'Person' })
  const box = (await panel(page).boundingBox())!
  await page.mouse.move(box.x + 20, box.y + box.height - 20)
  await page.mouse.down()
  await page.mouse.move(2, 2)
  await page.mouse.up()
  await expect(dialog(page)).toBeVisible()
  await expect.poll(() => calls(page)).toBe(0)
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toHaveCount(0)
  await expect.poll(() => calls(page)).toBe(1)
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

test('it stays inside a narrow screen, with backdrop beside it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await opened(page, { title: 'Person' })
  const at = await edges(page)
  expect(at.right).toBe(0)
  expect(at.left).toBeGreaterThan(0)
  expect(at.width).toBeLessThan(at.viewport)
})

test('it slides in, and with `still` on the root it does not', async ({
  page,
}) => {
  await page.evaluate(() => {
    window.calls = []
    document.addEventListener('animationstart', (e) =>
      window.calls.push([e.animationName]),
    )
  })
  await show(page, { open: true, title: 'Person' })
  await expect
    .poll(() => page.evaluate(() => window.calls.flat()))
    .toContain('mc-drawer-in')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)

  await page.evaluate(() => document.documentElement.classList.add('still'))
  await show(page, { open: true, title: 'Person' })
  await expect(dialog(page)).toBeVisible()
  // Two frames: any animation would have started by then.
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
  )
  expect(await page.evaluate(() => window.calls.flat())).not.toContain(
    'mc-drawer-in',
  )
  expect((await edges(page)).right).toBe(0)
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
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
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
