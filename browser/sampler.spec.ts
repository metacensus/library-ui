import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { glob } from 'node:fs/promises'
import { join } from 'node:path'

test.use({
  baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
})

const dist = join(import.meta.dirname, '../sampler/dist')

/**
 * The mode `modeOf` in `sampler/src/pages.ts` gives a path. That module reads
 * Vite's glob, which Node cannot load, so this says the rule again from the
 * criteria, and a disagreement fails the page's test.
 */
const modeOf = (path: string) =>
  /^\/apps(\/|$)/.test(path)
    ? 'Pretend app'
    : /^\/sketches(\/|$)/.test(path)
      ? 'Sketch'
      : 'Catalogue'

/** The path of each page the sampler builds, `/` among them. */
const pages: string[] = []
for await (const file of glob('**/*.html', { cwd: dist })) {
  pages.push(`/${file}`.replace(/index\.html$/, ''))
}
pages.sort()

test('the sampler builds pages', () => {
  expect(pages).not.toHaveLength(0)
})

// A page fails when an island never hydrates. That includes a `client:media`
// island whose query the viewport does not match, and a `client:visible`
// island in a closed or hidden container, which nothing scrolls into view:
// such an island wants `client:load`, or a deliberate exemption here.
for (const [i, path] of pages.entries()) {
  test(`${path} answers 200, hydrates every island, logs no error and names its mode, after another page`, async ({
    page,
  }) => {
    await page.goto(pages[(i + 1) % pages.length]!)
    // Leaving a page mid-request aborts it, which the browser logs as an error.
    await idle(page)
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    const response = await page.goto(path)
    // An island hydrates after the load event, a `client:visible` one once
    // scrolled into view. `astro-island` has no box (`display: contents`) and
    // Astro observes its children, so the first child with a box is what
    // scrolls. Each poll scrolls again, so an island whose child has no box
    // yet, or is recreated after the first pass, still hydrates.
    await page
      .waitForFunction(
        () => {
          const islands = document.querySelectorAll('astro-island[ssr]')
          for (const island of islands) {
            ;[...island.children]
              .find((child) => child.getClientRects().length)
              ?.scrollIntoView()
          }
          return islands.length === 0
        },
        undefined,
        { polling: 100, timeout: 5_000 },
      )
      .catch(() => {})
    await idle(page)
    expect(response?.status()).toBe(200)
    expect(errors).toEqual([])
    expect(
      await page
        .locator('astro-island[ssr]')
        .evaluateAll((islands) =>
          islands.map((island) => island.getAttribute('component-url')),
        ),
    ).toEqual([])
    // No `title` attribute: the lint cannot see `.astro` or what a library sets.
    if (!path.startsWith('/sketches/')) {
      expect(
        await page
          .locator('[title]:not(iframe)')
          .evaluateAll((elements) =>
            elements.map((element) => element.outerHTML.slice(0, 120)),
          ),
      ).toEqual([])
    }

    const mode = modeOf(path)
    expect(await page.title()).toMatch(new RegExp(`^.+ · ${mode} · Sampler$`))
    const banner = page.getByRole('region', { name: 'Sampler mode' })
    await expect(banner).toHaveCount(1)
    expect(
      await banner.evaluate(
        (element) =>
          element ===
          [...document.body.children].find(
            (child) => !['SCRIPT', 'STYLE'].includes(child.tagName),
          ),
      ),
      'the banner is the first content',
    ).toBe(true)
    await expect(banner.locator('strong')).toHaveText(mode)
    const switcher = banner.getByRole('navigation', { name: 'Sampler modes' })
    await expect(switcher.getByRole('link')).toHaveText([
      'Catalogue',
      'Pretend app',
      'Sketch',
    ])
    await expect(switcher.locator('[aria-current]')).toHaveText(mode)
    await expect(switcher.locator('[aria-current]')).toHaveCount(1)

    await page.setViewportSize({ width: 375, height: 812 })
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
      'the page scrolls sideways at 375px',
    ).toBeLessThanOrEqual(0)
  })
}

// One page of each mode: the banner's own words meet WCAG in both schemes.
for (const path of ['/button', '/apps/survey-desk/', '/sketches/charts']) {
  test(`${path}'s banner has no axe violation in light and dark`, async ({
    page,
  }) => {
    await page.goto(path)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const { violations } = await new AxeBuilder({ page })
        .include('[aria-label="Sampler mode"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, colorScheme).toEqual([])
    }
  })
}

// The three modes differ in fill and in edge, so none is mistaken for another.
test('each mode’s banner differs in fill and in edge', async ({ page }) => {
  const looks: { fill: string; edge: string }[] = []
  for (const path of ['/button', '/apps/survey-desk/', '/sketches/charts']) {
    await page.goto(path)
    looks.push(
      await page
        .getByRole('region', { name: 'Sampler mode' })
        .evaluate((banner) => {
          const style = getComputedStyle(banner)
          return {
            fill: style.backgroundColor,
            edge: style.borderBlockEndStyle,
          }
        }),
    )
  }
  expect(new Set(looks.map(({ fill }) => fill)).size).toBe(3)
  expect(new Set(looks.map(({ edge }) => edge)).size).toBe(3)
})

/** Waits for the network to settle, but never past what an assertion needs. */
async function idle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
}
