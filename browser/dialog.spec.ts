import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectFloats } from './rules/floats'
import { expectRingInside } from './rules/ring'

type Opts = {
  open: boolean
  title?: string
  label?: string
  closeControl?: boolean
  backdropClose?: boolean
  busy?: boolean
  search?: boolean
}

/** Mounts a page with a trigger and a Dialog whose `onClose` is logged and
 *  closes it, as a parent would. */
async function show(page: Page, opts: Opts) {
  await page.evaluate(({ search, ...opts }) => {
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
            } as never,
            h('p', null, 'Body'),
            h('input', { id: 'inside', 'aria-label': 'Inside' }),
            search &&
              h(ui.SearchInput, { label: 'Filter', defaultValue: 'ab' }),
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

test('it pads its sides half again its top and bottom', async ({ page }) => {
  await show(page, { open: true, title: 'Note' })
  expect(
    await dialog(page).evaluate((el) => getComputedStyle(el).padding),
  ).toBe('16px 24px')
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

test('it stays inside a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 })
  await show(page, { open: true, title: 'Note' })
  const box = (await dialog(page).boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(320)
  expect(box.y + box.height).toBeLessThanOrEqual(480)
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
    await expectFloats(dialog(page), scheme)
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
