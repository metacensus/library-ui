import { expect, test, type Page } from '@playwright/test'
import { sampler } from './origins'
import { glob } from 'node:fs/promises'
import { join } from 'node:path'
import { expectAccessible, sideways } from './review-desk'

test.use({
  baseURL: sampler,
})

const dist = join(import.meta.dirname, '../sampler/dist')

/** The path of each page the sampler builds, `/` among them. */
const pages: string[] = []
for await (const file of glob('**/*.html', { cwd: dist })) {
  pages.push(`/${file}`.replace(/index\.html$/, ''))
}
pages.sort()

// A page fails when an island never hydrates. That includes a `client:media`
// island whose query the viewport does not match, and a `client:visible`
// island in a closed or hidden container, which nothing scrolls into view:
// such an island wants `client:load`, or a deliberate exemption here.
for (const [i, path] of pages.entries()) {
  test(`${path} answers 200, hydrates every island, logs no error and carries no mode banner, after another page`, async ({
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
    await page.waitForFunction(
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
    expect(
      await page
        .locator('[title]:not(iframe)')
        .evaluateAll((elements) =>
          elements.map((element) => element.outerHTML.slice(0, 120)),
        ),
    ).toEqual([])

    expect(await page.title()).toMatch(/^.+ · Sampler$/)
    await expect(
      page.getByRole('region', { name: 'Sampler mode' }),
    ).toHaveCount(0)

    await page.setViewportSize({ width: 375, height: 812 })
    // Each control marked `data-sweep` is a radio that sets what its page
    // shows. The width is measured with the page as it comes and after each
    // control is chosen, every folded section opened, since what they show is
    // on the page too. The controls render in the browser after a fetch, so
    // the sweep waits for them where a page has any.
    const unfold = () =>
      page
        .locator('main details:not([open]) > summary')
        .evaluateAll((summaries) =>
          summaries.forEach((summary) => (summary as HTMLElement).click()),
        )
    const controls = page.locator('main [data-sweep]')
    if (path === '/pdf-reader/') await expect(controls.first()).toBeVisible()
    const swept = await controls.all()
    for (const control of [undefined, ...swept]) {
      await control?.check()
      await unfold()
      expect(
        await sideways(page),
        'the page scrolls sideways at 375px',
      ).toBeLessThanOrEqual(0)
    }
  })
}

test('/ links Review desk at /app/', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Review desk' })).toHaveAttribute(
    'href',
    '/app/',
  )
})

// One page of the catalogue, the home page and the frames, apart from the
// element pages their own specs check.
for (const path of ['/', '/frames/section-shell/']) {
  test(`${path} has no axe violation in light and dark`, async ({ page }) => {
    await page.goto(path)
    await expectAccessible(page)
  })
}

/** Waits for the network to settle; a network that does not fails the test. */
async function idle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 15_000 })
}
