import { expect, test } from '@playwright/test'
import { glob } from 'node:fs/promises'
import { join } from 'node:path'

test.use({
  baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
})

const dist = join(import.meta.dirname, '../sampler/dist')

/** The path of each page the sampler builds, `/` among them. */
const pages: string[] = []
for await (const file of glob('**/*.html', { cwd: dist })) {
  pages.push(`/${file}`.replace(/index\.html$/, ''))
}
pages.sort()

test('the sampler builds pages', () => {
  expect(pages).not.toHaveLength(0)
})

for (const [i, path] of pages.entries()) {
  test(`${path} answers 200 without a console error, after another page`, async ({
    page,
  }) => {
    await page.goto(pages[(i + 1) % pages.length]!)
    // Leaving a page mid-request aborts it, which the browser logs as an error.
    await page.waitForLoadState('networkidle')
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('pageerror', (error) => errors.push(error.message))
    const response = await page.goto(path)
    // An island hydrates after the load event, a `client:visible` one once
    // scrolled into view. `astro-island` has no box (`display: contents`) and
    // Astro observes its children, so a child is what scrolls.
    await page.evaluate(async () => {
      for (const island of document.querySelectorAll('astro-island[ssr]')) {
        island.firstElementChild?.scrollIntoView()
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    })
    await page
      .waitForFunction(() => !document.querySelector('astro-island[ssr]'), {
        timeout: 5_000,
      })
      .catch(() => {})
    await page.waitForLoadState('networkidle')
    expect(response?.status()).toBe(200)
    expect(errors).toEqual([])
    expect(
      await page
        .locator('astro-island[ssr]')
        .evaluateAll((islands) =>
          islands.map((island) => island.getAttribute('component-url')),
        ),
    ).toEqual([])
    // A title attribute is not used: a Tooltip, an EntityRef preview or a
    // Popover replaces it. The lint cannot see an `.astro` file, nor a title
    // that React Aria or pdf.js sets at runtime. A sketch is a retiring proposal.
    if (!path.startsWith('/sketches/')) {
      expect(
        await page
          .locator('[title]:not(iframe)')
          .evaluateAll((elements) =>
            elements.map((element) => element.outerHTML.slice(0, 120)),
          ),
      ).toEqual([])
    }
  })
}
