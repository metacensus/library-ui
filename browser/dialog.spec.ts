import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { expectFadeOnly, expectInstant, landed, stops } from './rules/motion'
import { expectRingInside } from './rules/ring'

type Opts = {
  open: boolean
  title?: string
  label?: string
  closeControl?: boolean
  backdropClose?: boolean
  busy?: boolean
  search?: boolean
  side?: 'center' | 'start' | 'end'
  size?: 'small' | 'medium' | 'large'
  description?: string
  closeLabel?: string
  /** A footer holding a submit, and a long body under it. */
  long?: boolean
}

/** Mounts a page with a trigger and a Dialog whose `onClose` is logged and
 *  closes it, as a parent would. */
async function show(page: Page, opts: Opts) {
  await page.evaluate(({ search, long, ...opts }) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (open: boolean, extra?: object) =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Page'),
          h(
            'button',
            { id: 'opener', onClick: () => void render(true) },
            'Open',
          ),
          h(
            ui.Dialog,
            {
              ...opts,
              ...extra,
              open,
              onClose: () => {
                window.calls.push(['close'])
                void render(false)
              },
              footer:
                long &&
                h(ui.FormActions, {
                  action: h(ui.Button, null, 'Accept'),
                }),
            } as never,
            h('p', null, 'Body'),
            h('input', { id: 'inside', 'aria-label': 'Inside' }),
            search &&
              h(ui.SearchInput, { label: 'Filter', defaultValue: 'ab' }),
            long &&
              Array.from({ length: 40 }, (_, i) =>
                h('p', { key: i }, `Clause ${i + 1}.`),
              ),
          ),
        ),
      )
    ;(window as unknown as { rerender: typeof render }).rerender = render
    return render(opts.open)
  }, opts)
}

const calls = (page: Page) => page.evaluate(() => window.calls.length)
const dialog = (page: Page) => page.locator('dialog')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('it opens from the trigger, and Escape closes it and returns focus', async ({
  page,
}) => {
  await show(page, { open: false, title: 'Note' })
  await expect(dialog(page)).toBeHidden()
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Note' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toBe(1)
})

test('its header, body and footer pad their sides twice their top and bottom', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', long: true })
  const padding = (selector: string) =>
    page.locator(selector).evaluate((el) => getComputedStyle(el).padding)
  expect(await padding('.mc-dialog-header')).toBe('16px 24px 8px')
  expect(await padding('.mc-dialog-footer')).toBe('12px 24px')
  expect(await padding('.mc-dialog')).toBe('0px')
})

test('it stays centred when a reset zeroes dialog margins', async ({
  page,
}) => {
  // A reset in a layer ahead of the library's, as Tailwind's preflight is.
  await page.evaluate(() => {
    const reset = document.createElement('style')
    reset.textContent = '@layer base, mc; @layer base { dialog { margin: 0 } }'
    document.head.prepend(reset)
  })
  await show(page, { open: true, title: 'Note' })
  const box = await dialog(page).boundingBox()
  const view = page.viewportSize()!
  expect(box!.x + box!.width / 2).toBeCloseTo(view.width / 2, 0)
  expect(box!.y + box!.height / 2).toBeCloseTo(view.height / 2, 0)
})

test('the background is inert, and focus starts on the close control', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note' })
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.locator('#opener').focus()
  await expect(page.locator('#opener')).not.toBeFocused()
})

test('the close control closes it once', async ({ page }) => {
  await show(page, { open: true, label: 'Source' })
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect.poll(() => calls(page)).toBe(1)
})

test('with closeControl false it has no close button and Escape still closes it', async ({
  page,
}) => {
  await show(page, { open: false, title: 'Note', closeControl: false })
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toBe(1)
})

test('a press on the backdrop closes it; a drag out from inside does not', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note' })
  const box = (await dialog(page).boundingBox())!
  await page.mouse.move(box.x + 20, box.y + box.height - 20)
  await page.mouse.down()
  await page.mouse.move(2, 2)
  await page.mouse.up()
  await expect(dialog(page)).toBeVisible()
  await expect.poll(() => calls(page)).toBe(0)
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toBeHidden()
  await expect.poll(() => calls(page)).toBe(1)
})

test('parent closing it does not call onClose', async ({ page }) => {
  await show(page, { open: true, title: 'Note' })
  await page.evaluate(() =>
    (window as unknown as { rerender: (o: boolean) => Promise<void> }).rerender(
      false,
    ),
  )
  await expect(dialog(page)).toBeHidden()
  await expect.poll(() => calls(page)).toBe(0)
})

test('below 36rem of viewport it is a sheet: full width at the bottom, its top corners rounded', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 640 })
  await show(page, { open: true, title: 'Note' })
  await landed(page)
  const box = (await dialog(page).boundingBox())!
  expect(box.x).toBe(0)
  expect(box.width).toBe(375)
  expect(Math.round(box.y + box.height)).toBe(640)
  expect(
    await dialog(page).evaluate((el) => {
      const style = getComputedStyle(el)
      return [style.borderTopLeftRadius, style.borderBottomLeftRadius]
    }),
  ).toEqual(['10px', '0px'])
})

for (const [size, width] of [
  ['small', 384],
  ['medium', 512],
  ['large', 768],
] as const)
  test(`at size ${size} it is ${width}px wide on a wide screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await show(page, { open: true, title: 'Note', size })
    await landed(page)
    expect((await dialog(page).boundingBox())!.width).toBe(width)
  })

test('a description under the title describes it', async ({ page }) => {
  await show(page, { open: true, title: 'Note', description: 'Said once.' })
  await expect(dialog(page)).toHaveAccessibleDescription('Said once.')
})

test('the body scrolls alone, the footer outside it, its hairline showing only while more is below', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 })
  await show(page, { open: true, title: 'Note', long: true })
  await landed(page)
  const body = page.locator('.mc-dialog-body')
  const footer = page.locator('.mc-dialog-footer')
  expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(
    true,
  )
  expect(await footer.evaluate((el) => !!el.closest('.mc-dialog-body'))).toBe(
    false,
  )
  const [d, f] = [
    (await dialog(page).boundingBox())!,
    (await footer.boundingBox())!,
  ]
  expect(Math.round(f.y + f.height)).toBe(Math.round(d.y + d.height - 1))
  const clear = () =>
    footer.evaluate((el) =>
      /rgba\(0, 0, 0, 0\)|\/ 0\)$/.test(getComputedStyle(el).borderTopColor),
    )
  expect(await clear()).toBe(false)
  await body.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  // Firefox runs no scroll-driven animation, so its hairline always shows.
  await expect.poll(clear).toBe(browserName !== 'firefox')
})

test('the close control is named by closeLabel, and its tooltip paints above the dialog', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', closeLabel: 'Shut' })
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  const close = page.getByRole('button', { name: 'Shut' })
  await expect(close).toBeFocused()
  const tip = page.locator('.mc-tooltip')
  await expect(tip).toHaveText('Shut')
  await landed(page)
  expect(
    await tip.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return el.contains(
        document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        ),
      )
    }),
  ).toBe(true)
})

for (const panel of ['menu', 'popover'] as const)
  test(`a ${panel} opened inside it paints above it, and Escape closes the ${panel} first`, async ({
    page,
  }) => {
    await page.evaluate((panel) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          ui.Dialog,
          { open: true, onClose() {}, title: 'Person', side: 'end' },
          panel === 'menu'
            ? h(ui.Menu, {
                trigger: 'Actions',
                items: [{ id: 'a', label: 'A' }],
              })
            : h(ui.Popover, { trigger: 'About', children: 'Text' }),
        ),
      )
    }, panel)
    await page
      .getByRole('button', { name: panel === 'menu' ? 'Actions' : 'About' })
      .click()
    const opened = page.getByRole(panel === 'menu' ? 'menu' : 'dialog', {
      name: panel === 'menu' ? undefined : 'About',
    })
    await expect(opened).toBeVisible()
    await landed(page)
    expect(
      await opened.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const top = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        )
        return el.contains(top)
      }),
    ).toBe(true)
    await page.keyboard.press('Escape')
    await expect(opened).toHaveCount(0)
    await expect(page.getByRole('dialog', { name: 'Person' })).toBeVisible()
  })

/** The dialog's edges against the viewport's, which excludes a scrollbar. */
const edges = (page: Page) =>
  dialog(page).evaluate((el) => {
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

for (const dir of ['ltr', 'rtl'] as const)
  for (const side of ['start', 'end'] as const)
    test(`side ${side} in ${dir} meets its edge, full height, keeping its mc-drawer class`, async ({
      page,
    }) => {
      await page.evaluate((d) => (document.documentElement.dir = d), dir)
      await show(page, { open: true, title: 'Person', side })
      await landed(page)
      await expect(dialog(page)).toHaveClass(/\bmc-drawer\b/)
      const right = (side === 'end') === (dir === 'ltr')
      const at = await edges(page)
      expect(right ? at.right : at.left).toBe(0)
      expect(right ? at.left : at.right).toBeGreaterThan(0)
      expect([at.top, at.bottom]).toEqual([0, 0])
    })

test('an edge dialog stays inside a narrow screen, with backdrop beside it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await show(page, { open: true, title: 'Person', side: 'end' })
  await landed(page)
  const at = await edges(page)
  expect(at.right).toBe(0)
  expect(at.left).toBeGreaterThan(0)
  expect(at.width).toBeLessThan(at.viewport)
})

for (const side of ['center', 'start'] as const)
  test(`opening, the ${side} dialog moves in and its backdrop fades; reduced motion leaves fades, and a key lands it at once`, async ({
    page,
  }) => {
    await show(page, { open: false, title: 'Note', side })
    await page.locator('#opener').click()
    await expect
      .poll(() => dialog(page).evaluate((el) => el.getAnimations().length))
      .toBeGreaterThan(0)
    await landed(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
    await stops(page, async () => {
      await page.locator('#opener').click()
      await expectFadeOnly(dialog(page))
      await landed(page)
      await page.keyboard.press('Escape')
      await expect(dialog(page)).toBeHidden()
    })
    await page.evaluate(() => new Function(window.harness.ui.displayScript)())
    await page.locator('#opener').focus()
    await page.keyboard.press('Enter')
    await expect(dialog(page)).toBeVisible()
    await expectInstant(dialog(page))
  })

for (const scheme of ['light', 'dark'] as const)
  for (const naming of [{ title: 'Note' }, { label: 'Source' }])
    test(`it passes axe open in ${scheme}, named by ${Object.keys(naming)[0]}`, async ({
      page,
    }) => {
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await show(page, { open: true, ...naming })
      await expect(dialog(page)).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })

for (const scheme of ['light', 'dark'] as const)
  test(`its panel floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.evaluate(
      (s) => document.documentElement.classList.add(s),
      scheme,
    )
    await show(page, { open: true, title: 'Note' })
    await landed(page)
    await expectFloats(dialog(page), scheme, 'modal')
  })

for (const scheme of ['light', 'dark'] as const)
  for (const side of ['start', 'end'] as const)
    test(`its ${side} panel passes axe and floats on the float tokens in ${scheme}`, async ({
      page,
    }) => {
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await show(page, { open: true, title: 'Person', side })
      await landed(page)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await expectFloats(dialog(page), scheme, 'modal')
    })

const rerender = (page: Page, open: boolean, opts: Partial<Opts>) =>
  page.evaluate(
    ([o, x]) =>
      (
        window as unknown as {
          rerender: (open: boolean, opts: object) => Promise<void>
        }
      ).rerender(o as boolean, x as object),
    [open, opts] as const,
  )

test('with backdropClose false a press on the backdrop does nothing and Escape still closes it', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', backdropClose: false })
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toBeVisible()
  await expect.poll(() => calls(page)).toBe(0)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect.poll(() => calls(page)).toBe(1)
})

test('while busy nothing the reader does closes it, and focus stays inside', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', busy: true })
  await page.locator('#inside').focus()
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  await page.mouse.click(2, 2)
  const close = page.getByRole('button', { name: 'Close' })
  await close.click({ force: true })
  await expect(dialog(page)).toBeVisible()
  await expect.poll(() => calls(page)).toBe(0)
  await expect(close).toHaveAttribute('aria-disabled', 'true')
  await expect(dialog(page)).toHaveAttribute('aria-busy', 'true')
  await close.focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('#inside')).toBeFocused()
  await expect(page.locator('#opener')).not.toBeFocused()
})

test('when busy ends the lock lifts and Escape closes it, returning focus to the opener', async ({
  page,
}) => {
  await show(page, { open: false, title: 'Note' })
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await rerender(page, true, { busy: true })
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeVisible()
  await rerender(page, true, { busy: false })
  await expect(dialog(page)).not.toHaveAttribute('aria-busy')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  await expect.poll(() => calls(page)).toBe(1)
})

for (const scheme of ['light', 'dark'] as const)
  test(`it passes axe while busy in ${scheme}`, async ({ page }) => {
    await page.evaluate(
      (s) => document.documentElement.classList.add(s),
      scheme,
    )
    await show(page, { open: true, title: 'Note', busy: true })
    await expect(dialog(page)).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })

test('while busy a SearchInput inside still clears on Escape, then Escape is held', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', busy: true, search: true })
  const filter = page.getByRole('searchbox', { name: 'Filter' })
  await filter.focus()
  await page.keyboard.press('Escape')
  await expect(filter).toHaveValue('')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeVisible()
  await expect.poll(() => calls(page)).toBe(0)
})

test('a closed Dialog left busy does not take Escape from the page', async ({
  page,
}) => {
  await show(page, { open: false, title: 'Note', busy: true })
  await page.evaluate(() => {
    ;(window as unknown as { seen: boolean[] }).seen = []
    document.addEventListener('keydown', (e) =>
      (window as unknown as { seen: boolean[] }).seen.push(e.defaultPrevented),
    )
  })
  await page.locator('#opener').focus()
  await page.keyboard.press('Escape')
  expect(
    await page.evaluate(() => (window as unknown as { seen: boolean[] }).seen),
  ).toEqual([false])
})

test('while busy Escape is held after the focused control goes disabled', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', busy: true })
  await page.evaluate(() => {
    const b = document.createElement('button')
    b.id = 'save'
    b.textContent = 'Save'
    document.querySelector('.mc-dialog-body')!.append(b)
  })
  await page.locator('#save').focus()
  await page.evaluate(() => {
    ;(document.querySelector('#save') as HTMLButtonElement).disabled = true
  })
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeVisible()
  await expect.poll(() => calls(page)).toBe(0)
})

declare global {
  interface Window {
    /** Settles the submit the form dialog is waiting on. */
    settle: (ok: boolean) => void
  }
}

/** Mounts a Dialog that is a form, with a field and a SubmitButton in its
 *  footer, whose submit waits on `window.settle` and is logged with the
 *  field's value. */
async function form(page: Page) {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (open: boolean) =>
      mount(
        h(
          'main',
          null,
          h(
            'button',
            { id: 'opener', onClick: () => void render(true) },
            'Open',
          ),
          h(
            ui.Dialog,
            {
              title: 'Rename',
              open,
              onClose: () => {
                window.calls.push(['close'])
                void render(false)
              },
              onSubmit: (_: unknown, data: FormData) => {
                window.calls.push(['submit', String(data.get('name'))])
                return new Promise<void>((resolve, reject) => {
                  window.settle = (ok) =>
                    ok ? resolve() : reject(new Error('Not saved.'))
                })
              },
              footer: h(ui.FormActions, {
                action: h(
                  ui.SubmitButton,
                  { pendingLabel: 'Saving', doneLabel: 'Saved' },
                  'Save',
                ),
              }),
            },
            h(
              ui.Field,
              null,
              h(ui.Label, null, 'Name'),
              h(ui.Input, { name: 'name', defaultValue: 'Ada' }),
            ),
          ),
        ),
      )
    return render(true)
  })
}

test('with onSubmit, Enter in a field submits; while pending Escape and the backdrop are held; done shows, then it closes', async ({
  page,
}) => {
  await form(page)
  await page.getByRole('textbox', { name: 'Name' }).focus()
  await page.keyboard.press('Enter')
  expect(await page.evaluate(() => window.calls)).toEqual([['submit', 'Ada']])
  await expect(dialog(page)).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByRole('button', { name: 'Close' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await page.keyboard.press('Escape')
  await page.mouse.click(2, 2)
  await expect(dialog(page)).toBeVisible()
  await expect(page.locator('.mc-form-actions')).toContainText('Saving')
  await page.evaluate(() => window.settle(true))
  await expect(page.locator('.mc-form-actions')).toContainText('Saved')
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page)).toBeHidden()
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['submit', 'Ada'],
    ['close'],
  ])
})

test('with onSubmit, a failure keeps it open, saying why above the actions, and the lock lifts', async ({
  page,
}) => {
  await form(page)
  await page.getByRole('button', { name: 'Save' }).click()
  await page.evaluate(() => window.settle(false))
  await expect(page.locator('.mc-form-alert')).toHaveText('Not saved.')
  await expect(dialog(page)).not.toHaveAttribute('aria-busy')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['submit', 'Ada'],
    ['close'],
  ])
})

const sampler = Number(process.env.HARNESS_PORT ?? 5919) + 2

for (const scheme of ['light', 'dark'] as const)
  for (const [width, root] of [
    [375, 16],
    [1280, 16],
    [1280, 12],
  ] as const)
    test(`a full-width field and an edge-flush button keep their whole focus ring inside the body in ${scheme} at ${width}px with a ${root}px root font`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      await page.goto(`http://localhost:${sampler}/dialog/`)
      await page.evaluate(
        ([s, root]) => {
          document.documentElement.classList.add(s as string)
          document.documentElement.style.fontSize = `${root}px`
        },
        [scheme, root],
      )
      await page
        .locator('#edges')
        .getByRole('button', { name: 'Open', exact: true })
        .click()
      const open = page.getByRole('dialog', { name: 'Edit the name' })
      await expect(open).toBeVisible()
      for (const control of [
        open.getByRole('textbox', { name: 'Name' }),
        open.getByRole('button', { name: 'Save' }),
      ]) {
        await expectRingInside(control, '.mc-dialog-body')
      }
    })
