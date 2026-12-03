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
    // An island hydrates after the load event, a `client:visible` one once scrolled into view.
    await page.evaluate(async () => {
      for (const island of document.querySelectorAll('astro-island[ssr]')) {
        island.scrollIntoView()
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
    })
    await page.waitForFunction(
      () => !document.querySelector('astro-island[ssr]'),
    )
    await page.waitForLoadState('networkidle')
    expect(response?.status()).toBe(200)
    expect(errors).toEqual([])
  })
}
