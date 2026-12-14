import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'

// A 1x1 transparent PNG.
const photo =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

const mount = (page: Page) =>
  page.evaluate((photo) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Members'),
        h(ui.PersonMark, { name: 'Ada B. Lovelace', size: 'compact' }),
        h(ui.PersonMark, { name: 'Plato' }),
        h(ui.PersonMark, { name: 'Casey Sample', image: photo, size: 'large' }),
        h(ui.PersonMark, { name: 'Failing Photo', image: '/missing.png' }),
        h(
          'ul',
          null,
          h(
            'li',
            null,
            h(ui.PersonMark, { name: 'Hidden Beside', 'aria-hidden': true }),
            'Hidden Beside',
          ),
        ),
      ),
    )
  }, photo)

test('a mark says its name, and the initials are the first and last words', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await expect(page.getByRole('img', { name: 'Ada B. Lovelace' })).toHaveText(
    'AL',
  )
  await expect(page.getByRole('img', { name: 'Plato' })).toHaveText('P')
})

test('beside a visible name the mark is hidden, so the name is read once', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  await expect(page.getByRole('img', { name: 'Hidden Beside' })).toHaveCount(0)
  await expect(page.getByRole('listitem')).toHaveText('HBHidden Beside')
})

test('each size is drawn at its own width', async ({ page }) => {
  await page.goto('/')
  await mount(page)
  const width = (name: string) =>
    page
      .getByRole('img', { name })
      .evaluate((el) => el.getBoundingClientRect().width)
  expect(await width('Ada B. Lovelace')).toBe(20)
  expect(await width('Plato')).toBe(32)
  expect(await width('Casey Sample')).toBe(48)
})

test('a photo lies over the initials, and a photo that fails leaves them', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  const casey = page.getByRole('img', { name: 'Casey Sample' })
  await expect(casey.locator('img')).toHaveAttribute('alt', '')
  await expect(casey).toContainText('CS')
  const box = await casey.boundingBox()
  expect(await casey.locator('img').boundingBox()).toEqual(box)
  const failing = page.getByRole('img', { name: 'Failing Photo' })
  await expect(failing).toContainText('FP')
  await expect(failing).toBeVisible()
})

test('the initials read at 4.5 to 1 in light and dark', async ({ page }) => {
  await page.goto('/')
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const mark = page.getByRole('img', { name: 'Plato' })
    const [ink, fill] = await drawn(mark, ['color', 'background-color'])
    expect(contrast(ink!, fill!)).toBeGreaterThanOrEqual(4.5)
  }
})

test('axe finds nothing in light or dark', async ({ page }) => {
  await page.goto('/')
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
