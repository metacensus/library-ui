import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PersonMark } from '@metacensus/library-ui'
import { contrast, drawn } from './rules/contrast'

// An opaque photo, so it shows in a screenshot.
const photo = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#3a6"/></svg>',
)}`
// A data URL that is no image: it fails without a request.
const broken = 'data:image/png,'

const mount = (page: Page) =>
  page.evaluate(
    ({ photo, broken }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Members'),
          h(ui.PersonMark, { name: 'Ada B. Lovelace', size: 'compact' }),
          h(ui.PersonMark, { name: 'Plato' }),
          h(ui.PersonMark, {
            name: 'Casey Sample',
            image: photo,
            size: 'large',
          }),
          h(ui.PersonMark, { name: 'Failing Photo', image: broken }),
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
    },
    { photo, broken },
  )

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

test('a photo lies over the initials, and a photo that fails draws nothing over them', async ({
  page,
}) => {
  await page.goto('/')
  await mount(page)
  /** The mark as drawn, and as drawn with a photo that holds no picture. */
  const withAndWithout = async (name: string) => {
    const mark = page.getByRole('img', { name })
    const drawn = await mark.screenshot()
    await mark
      .locator('.mc-person-mark-photo')
      .evaluate((el) => el.removeAttribute('src'))
    return [drawn, await mark.screenshot()]
  }
  const casey = page.getByRole('img', { name: 'Casey Sample' })
  await expect(casey).toContainText('CS')
  expect(await casey.locator('.mc-person-mark-photo').boundingBox()).toEqual(
    await casey.boundingBox(),
  )
  const [shown, bare] = await withAndWithout('Casey Sample')
  expect(shown, 'the photo is drawn').not.toEqual(bare)

  const failed = await page.evaluate(
    (src) =>
      new Promise((done) => {
        const img = new Image()
        img.onload = () => done(false)
        img.onerror = () => done(true)
        img.src = src
      }),
    broken,
  )
  expect(failed, 'the photo fails to load').toBe(true)
  await expect(page.getByRole('img', { name: 'Failing Photo' })).toContainText(
    'FP',
  )
  const [failing, initials] = await withAndWithout('Failing Photo')
  expect(failing, 'the failed photo draws nothing').toEqual(initials)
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

test(
  'axe finds nothing in light or dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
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
  },
)

test.describe('under style-src self, with JS disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('a server-rendered photo covers the mark', async ({ page }) => {
    await page.route('/person', (route) =>
      route.fulfill({
        contentType: 'text/html',
        headers: {
          'content-security-policy':
            "default-src 'self'; style-src 'self'; img-src data:",
        },
        body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Person</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
          h(PersonMark, { name: 'Casey Sample', image: photo, size: 'large' }),
        )}</body></html>`,
      }),
    )
    await page.goto('/person')
    expect(await page.locator('[style]').count()).toBe(0)
    const mark = page.getByRole('img', { name: 'Casey Sample' })
    const image = mark.locator('img.mc-person-mark-photo')
    expect(await image.boundingBox()).toEqual(await mark.boundingBox())
    await expect(image).toHaveCSS('object-fit', 'cover')
    expect(
      await image.evaluate((el: HTMLImageElement) => el.naturalWidth),
    ).toBeGreaterThan(0)
  })
})
