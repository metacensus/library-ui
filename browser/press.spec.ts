import { expect, test, type Page } from '@playwright/test'

/** Two Buttons, a disabled one, a section-bar link and an IconButton link on
 *  a Purple ground. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Press'),
        h(ui.Button, null, 'Save'),
        h(ui.Button, { variant: 'danger' }, 'Delete'),
        h(ui.Button, { disabled: true }, 'Wait'),
        h(
          'nav',
          { className: 'mc-section-bar', 'aria-label': 'Sections' },
          h('a', { href: '#a' }, 'Methods'),
        ),
        h(
          'div',
          { className: 'mc-ground-inverse' },
          h(ui.IconButton, {
            icon: h(ui.CloseIcon),
            label: 'Dismiss',
            href: '#x',
          }),
        ),
      ),
    )
  })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

const scale = (page: Page, name: string) =>
  page
    .getByRole('button', { name })
    .evaluate((el) => getComputedStyle(el).scale)

test('a pressed button shrinks and darkens, and lets go on release', async ({
  page,
}) => {
  const save = page.getByRole('button', { name: 'Save' })
  const rest = await save.evaluate((el) => getComputedStyle(el).backgroundColor)
  await save.hover()
  await page.mouse.down()
  await expect.poll(() => scale(page, 'Save')).toBe('0.97')
  const pressed = await save.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  )
  expect(pressed).not.toBe(rest)
  await page.mouse.up()
  await expect.poll(() => scale(page, 'Save')).toBe('none')
})

test('a disabled button answers no press', async ({ page }) => {
  const wait = page.getByRole('button', { name: 'Wait' })
  await wait.hover()
  await page.mouse.down()
  expect(await scale(page, 'Wait')).toBe('none')
  await page.mouse.up()
})

test('still motion keeps the fill and drops the shrink', async ({ page }) => {
  await page.evaluate(() => document.documentElement.classList.add('still'))
  const delete_ = page.getByRole('button', { name: 'Delete' })
  const rest = await delete_.evaluate(
    (el) => getComputedStyle(el).backgroundColor,
  )
  await delete_.hover()
  await page.mouse.down()
  await expect
    .poll(() => delete_.evaluate((el) => getComputedStyle(el).backgroundColor))
    .not.toBe(rest)
  expect(await scale(page, 'Delete')).toBe('none')
  await page.mouse.up()
})

test('a section-bar link is a 24px target at least, and shows the ring on focus', async ({
  page,
}) => {
  const link = page.getByRole('link', { name: 'Methods' })
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24)
  await page.keyboard.press('Tab')
  await link.focus()
  await expect
    .poll(() => link.evaluate((el) => getComputedStyle(el).outlineStyle))
    .toBe('solid')
})

test('an inverse Button draws its ring in the fill ink', async ({ page }) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(h(ui.Button, { variant: 'inverse' }, 'Inverse'))
  })
  const [ring, want] = await page
    .getByRole('button', { name: 'Inverse' })
    .evaluate((el) => {
      const read = (value: string) => {
        const probe = document.createElement('i')
        probe.style.color = value
        document.body.append(probe)
        const colour = getComputedStyle(probe).color
        probe.remove()
        return colour
      }
      return [
        read(getComputedStyle(el).getPropertyValue('--mc-focus-color')),
        read('var(--mc-ink-on-fill)'),
      ]
    })
  expect(ring).toBe(want)
})

test.describe('with a coarse pointer', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the search clear keeps its absolute box and every target reaches 44px', async ({
    page,
  }) => {
    await page.goto('/')
    expect(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
    ).toBe(true)
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h(ui.SearchInput, { label: 'Filter', defaultValue: 'x' }),
          h(ui.IconButton, { icon: h(ui.CloseIcon), label: 'Dismiss' }),
        ),
      )
    })
    const clear = page.locator('.mc-search-clear')
    expect(await clear.evaluate((el) => getComputedStyle(el).position)).toBe(
      'absolute',
    )
    const target = (selector: string) =>
      page.locator(selector).evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const after = getComputedStyle(el, '::after')
        const grow = (v: string) => parseFloat(v) || 0
        return [
          rect.width - grow(after.insetInlineStart) * 2,
          rect.height - grow(after.insetBlockStart) * 2,
        ]
      })
    for (const size of [
      await target('.mc-search-clear'),
      await target('.mc-icon-button:not(.mc-search-clear)'),
    ])
      for (const side of size) expect(side).toBeGreaterThanOrEqual(44)
  })
})
