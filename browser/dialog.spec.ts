import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { sampler } from './origins'
import { faded } from './rules/fade'
import { expectFloats } from './rules/floats'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  landed,
  release,
  slow,
  stops,
} from './rules/motion'
import { expectRingInside } from './rules/ring'

/** Compile-only: a page-rooted dialog names a page and takes no title. */
export function typeChecks(
  ui: typeof window.harness.ui,
  maybe: string | undefined,
) {
  const base = { open: true, levels: [], onBack() {}, onClose() {} }
  ui.Dialog({ ...base, page: 'Report' })
  // @ts-expect-error a page that may be absent leaves the dialog unnamed
  ui.Dialog({ ...base, page: maybe })
  // @ts-expect-error a page-rooted dialog takes no title
  ui.Dialog({ ...base, page: 'Report', title: 'Report' })
}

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

test('a press reopening it before the close event of Escape arrives opens it', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note' })
  await expect(dialog(page)).toBeVisible()
  // The native close event is queued as a task, so nothing here lets it run.
  await page.evaluate(async () => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
    await Promise.resolve()
    document.querySelector<HTMLElement>('#opener')!.click()
  })
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 100)))
  await expect(dialog(page)).toBeVisible()
  expect(await calls(page)).toBe(1)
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

test('the background is inert, and focus starts on its heading', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note' })
  await expect(page.getByRole('heading', { name: 'Note' })).toBeFocused()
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
  // An engine without scroll-driven animations shows the hairline always.
  const driven = await page.evaluate(() =>
    CSS.supports('animation-timeline: scroll()'),
  )
  await expect.poll(clear).toBe(driven)
})

test('the close control is named by closeLabel, and its tooltip paints above the dialog', async ({
  page,
}) => {
  await show(page, { open: true, title: 'Note', closeLabel: 'Shut' })
  await page.keyboard.press('Tab')
  const close = page.getByRole('button', { name: 'Shut' })
  await expect(close).toBeFocused()
  const tip = page.locator('.mc-tooltip')
  await expect(tip).toHaveText('Shut')
  await landed(page)
  expect(
    await tip.evaluate((el) => {
      // A focus-shown tooltip takes no pointer events; hit-test it as if it did.
      el.style.pointerEvents = 'auto'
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

test('opening, it and its backdrop only fade, over 200 ms, under every motion; a key lands it at once', async ({
  page,
}) => {
  await show(page, { open: false, title: 'Note' })
  const opens = async () => {
    await hold(page)
    await page.locator('#opener').click()
    await expect
      .poll(() => dialog(page).evaluate((el) => el.getAnimations().length))
      .toBeGreaterThan(0)
    expect(
      await dialog(page).evaluate((el) =>
        el
          .getAnimations()
          .map((a) => (a.effect as KeyframeEffect).getTiming().duration),
      ),
    ).toEqual(expect.arrayContaining([200]))
    await expectFadeOnly(dialog(page))
    await release(page)
    await landed(page)
    await page.keyboard.press('Escape')
    await expect(dialog(page)).toBeHidden()
  }
  await opens()
  await stops(page, opens)
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeVisible()
  await expectInstant(dialog(page))
})

test('closing, it fades out inert and out of the accessibility tree, letting the pointer through; reopened, it is read again', async ({
  page,
}) => {
  test.skip(
    !(await page.evaluate(() => CSS.supports('overlay', 'auto'))),
    'without `overlay` it leaves at once',
  )
  await show(page, { open: false, title: 'Note' })
  await page.locator('#opener').click()
  await landed(page)
  let undo = await slow(page, '.mc-dialog')
  await page.getByRole('button', { name: 'Close' }).click()
  const leaving = page.locator('dialog:not([open])[inert][aria-hidden="true"]')
  await expect(leaving).toHaveCount(1)
  expect(await leaving.evaluate((el) => getComputedStyle(el).display)).toBe(
    'flex',
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await calls(page)).toBe(1)
  await expect(page.locator('#opener')).toBeFocused()
  await page.keyboard.press('Tab')
  expect(
    await leaving.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(false)
  expect(
    await leaving.evaluate((el) => {
      const close = el.querySelector('button')!
      close.focus()
      return document.activeElement === close
    }),
  ).toBe(false)
  const box = (await leaving.boundingBox())!
  await page.evaluate(() => {
    window.presses = []
    addEventListener('pointerdown', (e) => window.presses.push(e.target!))
  })
  // At its centre, then on the backdrop beside it.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.click(box.x / 2, box.y + box.height / 2)
  expect(
    await leaving.evaluate((el) =>
      window.presses.map((target) => el.contains(target as Node)),
    ),
  ).toEqual([false, false])
  await undo()
  await expect(dialog(page)).not.toHaveAttribute('inert')
  await expect(dialog(page)).not.toHaveAttribute('aria-hidden')
  await page.locator('#opener').click()
  await landed(page)
  undo = await slow(page, '.mc-dialog')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(leaving).toHaveCount(1)
  await page.locator('#opener').click()
  await expect(page.getByRole('dialog', { name: 'Note' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Note' })).toBeFocused()
  await undo()
})

test(
  'it passes axe while it fades out',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await show(page, { open: false, title: 'Note' })
    await page.locator('#opener').click()
    await landed(page)
    const undo = await slow(page, '.mc-dialog')
    await page.getByRole('button', { name: 'Close' }).click()
    await expect(page.locator('dialog:not([open])[inert]')).toHaveCount(1)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
    expect(results.passes.map((r) => r.id)).toContain('aria-hidden-focus')
    await undo()
  },
)

for (const scheme of ['light', 'dark'] as const)
  for (const naming of [{ title: 'Note' }, { label: 'Source' }])
    test(
      `it passes axe open in ${scheme}, named by ${Object.keys(naming)[0]}`,
      { tag: '@chromium-only' },
      async ({ page }) => {
        await page.evaluate(
          (s) => document.documentElement.classList.add(s),
          scheme,
        )
        await show(page, { open: true, ...naming })
        await expect(dialog(page)).toBeVisible()
        await faded(page)
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
      },
    )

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
  test(
    `it passes axe while busy in ${scheme}`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.evaluate(
        (s) => document.documentElement.classList.add(s),
        scheme,
      )
      await show(page, { open: true, title: 'Note', busy: true })
      await expect(dialog(page)).toBeVisible()
      await faded(page)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    },
  )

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
    /** The target of each pointerdown, once a spec records them. */
    presses: EventTarget[]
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
      await page.goto(`${sampler}/dialog/`)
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

test('it is at most 640 tall, its width its size’s', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        ui.Dialog,
        { open: true, title: 'Note', onClose() {} },
        h('div', { style: { width: 3000, height: 3000 } }),
      ),
    )
  })
  await landed(page)
  const box = (await dialog(page).boundingBox())!
  expect(box.width).toBe(512)
  expect(box.height).toBe(640)
})

test('its backdrop is a 55% scrim blurred by 6px', async ({ page }) => {
  await show(page, { open: true, title: 'Note' })
  const backdrop = await dialog(page).evaluate((el) => {
    const s = getComputedStyle(el, '::backdrop')
    return { fill: s.backgroundColor, filter: s.backdropFilter }
  })
  expect(backdrop.filter).toBe('blur(6px)')
  expect(backdrop.fill).toMatch(/\/ 0?\.55\)|, 0\.55\)/)
})

type Level = { title: string; content: string }

/** A Dialog whose parent holds its levels, as a caller does: the root has a
 *  button that pushes "Note", and each level one that pushes the next. */
async function showLevels(page: Page) {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    let levels: Level[] = []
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
              open,
              title: 'Report',
              levels,
              onBack: (depth: number) => {
                window.calls.push(['back', depth])
                levels = levels.slice(0, depth)
                void render(true)
              },
              onClose: () => {
                window.calls.push(['close'])
                levels = []
                void render(false)
              },
            } as never,
            h(
              'button',
              {
                onClick: () => {
                  levels = [{ title: 'Note', content: 'Note body' }]
                  void render(true)
                },
              },
              'Open note',
            ),
          ),
        ),
      )
    return render(true)
  })
}

test('a level replaces the content, shows a breadcrumb and takes focus; the breadcrumb steps back', async ({
  page,
}) => {
  await showLevels(page)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await page.getByRole('button', { name: 'Open note' }).click()
  const trail = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(trail.getByRole('button', { name: 'Report' })).toBeVisible()
  const heading = trail.getByRole('heading', { name: 'Note' })
  await expect(heading).toHaveAttribute('aria-current', 'page')
  await expect(heading).toBeFocused()
  await expect(page.getByText('Note body')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Open note' })).toBeHidden()
  await expect(page.getByRole('dialog', { name: 'Note' })).toBeVisible()
  await trail.getByRole('button', { name: 'Report' }).click()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Open note' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Report' })).toBeFocused()
  expect(await page.evaluate(() => window.calls)).toEqual([['back', 0]])
})

test("each level's body and the header's trail or heading fade in as it shows, stepping in and back, and a dialog with no levels opens with both still", async ({
  page,
}) => {
  await showLevels(page)
  const body = page.locator('.mc-dialog-body:not([hidden])')
  const heading = page.locator('.mc-dialog-heading')
  const trail = page.locator('.mc-dialog-trail')
  await expect(body).toHaveCount(1)
  for (const still of [body, heading])
    expect(
      await still.evaluate((el) => getComputedStyle(el).animationName),
    ).toBe('none')
  const undo = await slow(page, '.mc-dialog')
  await page.getByRole('button', { name: 'Open note' }).click()
  await expect(body).toHaveText('Note body')
  await expectFadeOnly(body)
  await expectFadeOnly(trail)
  await undo()
  await landed(page)
  const slowed = await slow(page, '.mc-dialog')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Open note' })).toBeVisible()
  await expectFadeOnly(body)
  await expectFadeOnly(heading)
  await slowed()
})

test('Escape steps back a level, then closes it', async ({ page }) => {
  await showLevels(page)
  await page.getByRole('button', { name: 'Open note' }).click()
  await expect(page.getByText('Note body')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Open note' })).toBeVisible()
  await expect(dialog(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect
    .poll(() => page.evaluate(() => window.calls))
    .toEqual([['back', 0], ['close']])
})

/** A Dialog rooted at the page "Report", holding `levels` itself: the opener
 *  opens it on "Note", and `busy` holds it. */
async function showPage(page: Page, levels: Level[], busy = false) {
  await page.evaluate(
    ([levels, busy]) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      let held = levels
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
            h(ui.Dialog, {
              open,
              page: 'Report',
              levels: held,
              busy,
              onBack: (depth: number) => {
                window.calls.push(['back', depth])
                held = held.slice(0, depth)
                void render(true)
              },
              onClose: () => {
                window.calls.push(['close'])
                void render(false)
              },
            } as never),
          ),
        )
      return render(false)
    },
    [levels, busy] as const,
  )
  await page.locator('#opener').focus()
  await page.keyboard.press('Enter')
}

const note: Level = { title: 'Note', content: 'Note body' }
const detail: Level = { title: 'Detail', content: 'Detail body' }

test('stepping from one level to another, the trail fades in with the body', async ({
  page,
}) => {
  await showPage(page, [note, detail])
  await landed(page)
  const undo = await slow(page, '.mc-dialog')
  await page.keyboard.press('Escape')
  await expect(page.locator('.mc-dialog-body:not([hidden])')).toHaveText(
    'Note body',
  )
  await expectFadeOnly(page.locator('.mc-dialog-body:not([hidden])'))
  await expectFadeOnly(page.locator('.mc-dialog-trail'))
  await undo()
})

test('a page-rooted dialog names the page in its trail and the deepest level in its name', async ({
  page,
}) => {
  await showPage(page, [note])
  const trail = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(trail.getByRole('button', { name: 'Report' })).toBeVisible()
  await expect(trail.getByRole('heading', { name: 'Note' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByRole('dialog', { name: 'Note' })).toBeVisible()
  await expect(page.getByText('Note body')).toBeVisible()
})

test('the page crumb closes a page-rooted dialog through onClose and focus returns to the opener', async ({
  page,
}) => {
  await showPage(page, [note])
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('button', { name: 'Report' })
    .click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  expect(await page.evaluate(() => window.calls)).toEqual([['close']])
})

test('Escape at the first level of a page-rooted dialog closes it through onClose', async ({
  page,
}) => {
  await showPage(page, [note])
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.locator('#opener')).toBeFocused()
  expect(await page.evaluate(() => window.calls)).toEqual([['close']])
})

test('a page-rooted dialog with two levels steps back to the first by onBack(1)', async ({
  page,
}) => {
  await showPage(page, [note, detail])
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('button', { name: 'Note' })
    .click()
  await expect(dialog(page)).toBeVisible()
  await expect(page.getByText('Note body')).toBeVisible()
  expect(await page.evaluate(() => window.calls)).toEqual([['back', 1]])
})

test('a busy page-rooted dialog holds the page crumb', async ({ page }) => {
  await showPage(page, [note], true)
  const crumb = page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('button', { name: 'Report' })
  await expect(crumb).toHaveAttribute('aria-disabled', 'true')
  await crumb.click({ force: true })
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeVisible()
  expect(await page.evaluate(() => window.calls)).toEqual([])
})

test(
  'a level passes axe once the fade ends',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await showLevels(page)
    await page.getByRole('button', { name: 'Open note' }).click()
    await expect(page.getByText('Note body')).toBeVisible()
    await faded(page)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  },
)

test('opening a second Dialog closes the first: one is open at a time', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (first: boolean, second: boolean) =>
      mount(
        h(
          'main',
          null,
          h(ui.Dialog, {
            open: first,
            label: 'First',
            onClose: () => {
              window.calls.push(['first'])
              void render(false, second)
            },
          }),
          h(ui.Dialog, { open: second, label: 'Second', onClose() {} }),
        ),
      )
    ;(window as unknown as { both: typeof render }).both = render
    return render(true, false)
  })
  await expect(page.getByRole('dialog', { name: 'First' })).toBeVisible()
  await page.evaluate(() =>
    (window as unknown as { both: (a: boolean, b: boolean) => void }).both(
      true,
      true,
    ),
  )
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'First' })).toBeHidden()
  await expect
    .poll(() => page.evaluate(() => window.calls))
    .toEqual([['first']])
})

test('a second Dialog closes the first whole, though it holds a level', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (first: boolean, second: boolean) =>
      mount(
        h(
          'main',
          null,
          h(ui.Dialog, {
            open: first,
            label: 'First',
            levels: [{ title: 'Deeper', content: 'Deep body' }],
            onBack: () => window.calls.push(['back']),
            onClose: () => {
              window.calls.push(['first'])
              void render(false, second)
            },
          } as never),
          h(ui.Dialog, { open: second, label: 'Second', onClose() {} }),
        ),
      )
    ;(window as unknown as { open2: typeof render }).open2 = render
    return render(true, false)
  })
  await expect(page.getByText('Deep body')).toBeVisible()
  await page.evaluate(() =>
    (window as unknown as { open2: (a: boolean, b: boolean) => void }).open2(
      true,
      true,
    ),
  )
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'First' })).toBeHidden()
  await expect
    .poll(() => page.evaluate(() => window.calls))
    .toEqual([['first']])
})

test('a Dialog opened from the page closes the open one whole, though a focus mode inside it is a level', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (first: boolean, second: boolean) =>
      mount(
        h(
          'main',
          null,
          h(
            ui.Dialog,
            {
              open: first,
              label: 'First',
              onClose: () => {
                window.calls.push(['first'])
                void render(false, second)
              },
            },
            h(ui.Popover, {
              trigger: 'Outer',
              children: h(ui.Popover, {
                trigger: 'More',
                children: h('p', null, 'Deeper.'),
              }),
            }),
          ),
          h(ui.Dialog, { open: second, label: 'Second', onClose() {} }),
        ),
      )
    ;(window as unknown as { open2: typeof render }).open2 = render
    return render(true, false)
  })
  await page.getByRole('button', { name: 'Outer' }).click()
  await page.getByRole('button', { name: 'More' }).click()
  await expect(page.getByText('Deeper.')).toBeVisible()
  await page.evaluate(() =>
    (window as unknown as { open2: (a: boolean, b: boolean) => void }).open2(
      true,
      true,
    ),
  )
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'First' })).toBeHidden()
  await expect
    .poll(() => page.evaluate(() => window.calls))
    .toEqual([['first']])
  await expect(page.locator('[inert]')).toHaveCount(0)
  await expect(page.locator('.mc-popover-surface')).toHaveCount(0)
})

/** A page whose popover holds a button that opens a Dialog, beside the popover
 *  or, with `inside`, in a Dialog that holds the popover. */
const fromPopover = (page: Page, inside: boolean) =>
  page.evaluate((inside) => {
    const { ui, h, mount } = window.harness
    const render = (open: boolean): Promise<void> => {
      const popover = h(ui.Popover, {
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
      })
      const second = h(ui.Dialog, {
        open,
        title: 'Second',
        onClose: () => void render(false),
      })
      return mount(
        h(
          'main',
          null,
          inside
            ? h(
                ui.Dialog,
                { open: true, title: 'First', onClose() {} },
                popover,
                second,
              )
            : [popover, second],
        ),
      )
    }
    return render(false)
  }, inside)

test('a Dialog opened from a popover returns focus to the popover trigger', async ({
  page,
}) => {
  await fromPopover(page, false)
  await page.getByRole('button', { name: 'Actions' }).click()
  await page.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
})

test('a Dialog opened from a popover inside a Dialog steps back to the popover trigger', async ({
  page,
}) => {
  await fromPopover(page, true)
  await page.getByRole('button', { name: 'Actions' }).click()
  await page.getByRole('button', { name: 'Details' }).click()
  await expect(page.getByRole('heading', { name: 'Second' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'Second' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Actions' })).toBeFocused()
})

test('a Dialog opened by a click after a popover was dismissed does not return focus to that popover', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const render = (open: boolean): Promise<void> =>
      mount(
        h(
          'main',
          null,
          h(ui.Popover, { trigger: 'Actions', children: h('p', null, 'Body') }),
          h('button', { onClick: () => void render(true) }, 'Elsewhere'),
          h(ui.Dialog, {
            open,
            title: 'Later',
            onClose: () => void render(false),
          }),
        ),
      )
    return render(false)
  })
  await page.getByRole('button', { name: 'Actions' }).click()
  await expect(page.getByText('Body')).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(page.getByText('Body')).toHaveCount(0)
  await page.getByRole('button', { name: 'Elsewhere' }).click()
  await expect(page.getByRole('dialog', { name: 'Later' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Later' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Actions' })).not.toBeFocused()
})

/** Two Dialogs, "First" and "Second", each with `onClose` logged and closing
 *  it; `set` changes which is open and whether the first is busy. */
async function showPair(page: Page, state: PairState) {
  await page.evaluate((initial) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    let state = initial
    const render = () =>
      mount(
        h(
          'main',
          null,
          h('h1', null, 'Page'),
          ...(['first', 'second'] as const).map((which) =>
            h(
              ui.Dialog,
              {
                key: which,
                open: state[which],
                busy: which === 'first' && state.busy,
                title: which === 'first' ? 'First' : 'Second',
                onClose: () => {
                  window.calls.push([which])
                  state = { ...state, [which]: false }
                  void render()
                },
              } as never,
              h('p', null, `${which} body`),
            ),
          ),
        ),
      )
    ;(window as unknown as { set: (s: Partial<PairState>) => unknown }).set = (
      next,
    ) => {
      state = { ...state, ...next }
      return render()
    }
    return render()
  }, state)
}

type PairState = { first: boolean; second: boolean; busy: boolean }

const setPair = (page: Page, next: Partial<PairState>) =>
  page.evaluate(
    (n) =>
      (window as unknown as { set: (s: Partial<PairState>) => unknown }).set(n),
    next,
  )

test('a Dialog opened while another is busy waits closed, and replaces it once it is not', async ({
  page,
}) => {
  await showPair(page, { first: true, second: false, busy: true })
  await expect(page.getByRole('dialog', { name: 'First' })).toBeVisible()
  await setPair(page, { second: true })
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await expect(page.getByRole('dialog', { name: 'First' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'First' })).toBeVisible()
  expect(await calls(page)).toBe(0)
  await setPair(page, { busy: false })
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await expect.poll(() => calls(page)).toBe(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  await expect.poll(() => calls(page)).toBe(2)
})

test('a Dialog that waits and is closed by its parent never opens', async ({
  page,
}) => {
  await showPair(page, { first: true, second: false, busy: true })
  await setPair(page, { second: true })
  await setPair(page, { second: false })
  await setPair(page, { busy: false })
  await expect(page.getByRole('dialog', { name: 'First' })).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  expect(await calls(page)).toBe(0)
})

test('a Dialog opened while another is not busy replaces it at once', async ({
  page,
}) => {
  await showPair(page, { first: true, second: false, busy: false })
  await setPair(page, { second: true })
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await expect.poll(() => calls(page)).toBe(1)
})

test('a Dialog opened in the update that makes another busy waits for it', async ({
  page,
}) => {
  await showPair(page, { first: true, second: false, busy: false })
  await setPair(page, { busy: true, second: true })
  await expect(page.getByRole('dialog', { name: 'First' })).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await setPair(page, { busy: false })
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
})

for (const tall of [true, false])
  test(
    `with classic scrollbars, opening and closing it leaves a ${tall ? 'tall' : 'short'} page where it was`,
    { tag: '@chromium-only' },
    async ({ playwright, baseURL, viewport }) => {
      // Headless Chromium hides its scrollbars and macOS overlays them; this
      // browser draws a classic 15px bar on every platform.
      const browser = await playwright.chromium.launch({
        ignoreDefaultArgs: ['--hide-scrollbars'],
        args: ['--disable-features=OverlayScrollbar'],
      })
      try {
        const page = await browser.newPage({ baseURL, viewport })
        await page.goto('/')
        await show(page, { open: false, title: 'Note' })
        if (tall)
          await page.evaluate(() => {
            document.querySelector('main')!.style.minBlockSize = '300vh'
          })
        const width = () =>
          page.evaluate(() => document.querySelector('main')!.clientWidth)
        const bar = await page.evaluate(
          () => innerWidth - document.documentElement.clientWidth,
        )
        expect(bar > 0).toBe(tall)
        const rest = await width()
        await page.locator('#opener').click()
        await expect(dialog(page)).toBeVisible()
        expect(await width()).toBe(rest)
        await page.keyboard.press('Escape')
        await expect(dialog(page)).toBeHidden()
        expect(await width()).toBe(rest)
      } finally {
        await browser.close()
      }
    },
  )
