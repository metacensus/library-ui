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
  // 0 by 0 until decoded. Then drawn whole either way: complete when the mark
  // mounts, it shows as is, unmarked; complete after, it fades in on load.
  const photo = casey.locator('.mc-person-mark-photo')
  await photo.evaluate((img) => (img as HTMLImageElement).decode())
  await expect(photo).toHaveCSS('opacity', '1')
  expect(await photo.boundingBox()).toEqual(await casey.boundingBox())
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

test('a photo still loading is unseen over the initials and fades in as it loads; one that fails leaves them', async ({
  page,
}) => {
  // Each photo is held until the spec answers it.
  const held: Record<string, () => Promise<void>> = {}
  await page.route('/photo/*', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop()!
    held[name] = name.startsWith('fails')
      ? () => route.abort()
      : () =>
          route.fulfill({
            contentType: 'image/svg+xml',
            body: decodeURIComponent(photo.split(',')[1]!),
          })
  })
  await page.goto('/')
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.PersonMark, { name: 'Casey Sample', image: '/photo/loads' }),
        h(ui.PersonMark, { name: 'Failing Photo', image: '/photo/fails' }),
      ),
    )
  })
  const photoOf = (name: string) =>
    page.getByRole('img', { name }).locator('.mc-person-mark-photo')
  await expect.poll(() => Object.keys(held).sort()).toEqual(['fails', 'loads'])
  for (const name of ['Casey Sample', 'Failing Photo']) {
    await expect(photoOf(name)).toHaveCSS('opacity', '0')
    await expect(page.getByRole('img', { name })).toContainText(/^[A-Z]{2}$/)
  }

  await held.loads!()
  const casey = photoOf('Casey Sample')
  await expect(casey).toHaveAttribute('data-arrival', 'loaded')
  const fade = await casey.evaluate((el) => {
    const [appear] = el.getAnimations() as CSSAnimation[]
    appear!.pause()
    appear!.currentTime = 0
    return [appear!.animationName, getComputedStyle(el).opacity]
  })
  expect(fade).toEqual(['mc-appear', '0'])
  await casey.evaluate((el) => el.getAnimations()[0]!.finish())
  await expect(casey).toHaveCSS('opacity', '1')

  await held.fails!()
  const failing = photoOf('Failing Photo')
  await expect
    .poll(() => failing.evaluate((el: HTMLImageElement) => el.complete))
    .toBe(true)
  await expect(failing).toHaveCSS('opacity', '0')
  await expect(page.getByRole('img', { name: 'Failing Photo' })).toContainText(
    'FP',
  )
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
