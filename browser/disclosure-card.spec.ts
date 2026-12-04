import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Mounts one closed card, and an open one when `open` is given. */
const mount = async (page: Page, open = false) => {
  await page.goto('/')
  await page.evaluate((open) => {
    const { ui, h, mount } = window.harness
    const card = (summary: string, open: boolean) =>
      h(ui.DisclosureCard, { summary, open }, h('p', null, `${summary} detail`))
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Cards'),
        card('Methods', false),
        open && card('Sources', true),
      ),
    )
  }, open)
}

/** The platform exposes a `<details>`' `open` as its expanded state. */
const expanded = (page: Page, open: boolean) =>
  expect(page.locator('details').first()).toHaveJSProperty('open', open)
const detail = (page: Page) => page.getByText('Methods detail')
const marker = (page: Page, property: 'display' | 'transitionDuration') =>
  page
    .locator('.mc-disclosure-summary')
    .first()
    .evaluate(
      (summary, property) => getComputedStyle(summary, '::after')[property],
      property,
    )

test('a click on the summary shows the detail, and a second hides it', async ({
  page,
}) => {
  await mount(page)
  await expect(detail(page)).toBeHidden()
  await expanded(page, false)
  await page.locator('summary').click()
  await expect(detail(page)).toBeVisible()
  await expanded(page, true)
  await page.locator('summary').click()
  await expect(detail(page)).toBeHidden()
  await expanded(page, false)
})

test('Enter opens the focused summary and Space closes it', async ({
  page,
}) => {
  await mount(page)
  await page.locator('summary').focus()
  await expect(page.locator('summary')).toBeFocused()
  await page.keyboard.press('Enter')
  await expanded(page, true)
  await page.keyboard.press('Space')
  await expanded(page, false)
})

test('a parent that copies onToggle back into open controls the card', async ({
  page,
}) => {
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (open: boolean) =>
      mount(
        h(
          ui.DisclosureCard,
          {
            summary: 'Methods',
            open,
            onToggle: (event) => {
              window.calls.push([event.currentTarget.open])
              void render(event.currentTarget.open)
            },
          },
          h('p', null, 'Methods detail'),
        ),
      )
    ;(window as unknown as { rerender: typeof render }).rerender = render
    return render(false)
  })
  const rerender = (open: boolean) =>
    page.evaluate(
      (open) =>
        (
          window as unknown as { rerender: (o: boolean) => Promise<void> }
        ).rerender(open),
      open,
    )
  const calls = () => page.evaluate(() => window.calls)
  // Toggle fires on a later task; the poll keeps two changes from coalescing into one.
  await rerender(true)
  await expanded(page, true)
  await expect.poll(calls).toEqual([[true]])
  await rerender(false)
  await expanded(page, false)
  await expect.poll(calls).toEqual([[true], [false]])
  await page.locator('summary').click()
  await expanded(page, true)
  await expect.poll(calls).toEqual([[true], [false], [true]])
})

test.describe('with JS disabled', () => {
  test.use({
    javaScriptEnabled: false,
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 1}`,
  })

  test('a click on the server-rendered summary shows the detail', async ({
    page,
  }) => {
    await page.goto('/disclosure/')
    await expect(page.getByText('Detail', { exact: true })).toBeHidden()
    await page.locator('summary').click()
    await expect(page.getByText('Detail', { exact: true })).toBeVisible()
  })
})

test('print shows a closed card’s detail and hides the marker', async ({
  page,
}) => {
  await mount(page)
  await page.emulateMedia({ media: 'print' })
  await expect(detail(page)).toBeVisible()
  expect(await marker(page, 'display')).toBe('none')
})

test('still stops the marker’s turn', async ({ page }) => {
  await mount(page)
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await marker(page, 'transitionDuration')).toBe('0s')
})

test('axe finds nothing in light or dark, closed or open', async ({ page }) => {
  await mount(page, true)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
