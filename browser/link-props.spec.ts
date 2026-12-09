import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test.use({
  baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
})

const pages = [
  { path: '/nav/', name: 'Blog', to: '?to=blog' },
  { path: '/header/', name: 'MetaCensus', to: '?to=home' },
  { path: '/page-header/', name: 'Tasks', to: '?to=tasks' },
  { path: '/not-found/', name: 'Go to the home page', to: '?to=home' },
  { path: '/rail/', name: 'Datasets', to: '?to=datasets' },
  { path: '/tabs/', name: 'Questions', to: '?to=questions' },
]

for (const { path, name, to } of pages)
  test(`${path} routes a click and Enter on its link with no document load`, async ({
    page,
  }) => {
    await page.goto(path)
    await page.waitForFunction(
      () => document.querySelectorAll('#router astro-island[ssr]').length === 0,
    )
    await page.evaluate(() => {
      ;(window as unknown as { kept: boolean }).kept = true
    })
    const link = page
      .locator('#router')
      .getByRole('link', { name, exact: true })
    const expectRouted = async () => {
      expect(new URL(page.url()).pathname).toBe(path)
      await expect.poll(() => new URL(page.url()).search).toBe(to)
      expect(
        await page.evaluate(
          () => (window as unknown as { kept?: boolean }).kept,
        ),
      ).toBe(true)
    }

    await link.click()
    await expectRouted()
    if (path === '/nav/' || path === '/rail/' || path === '/tabs/') {
      await expect(link).toHaveAttribute(
        'aria-current',
        path === '/rail/' ? 'true' : 'page',
      )
      await expect(page.locator('#router [aria-current]')).toHaveCount(1)
    }

    await page.evaluate((p) => history.replaceState(null, '', p), path)
    await link.focus()
    await page.keyboard.press('Enter')
    await expectRouted()
    await expect(link).toBeFocused()
  })

for (const path of ['/rail/', '/tabs/'])
  test(`${path} with a router passes axe in light and dark and fits 375px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 })
    await page.goto(path)
    await page.waitForFunction(
      () => document.querySelectorAll('#router astro-island[ssr]').length === 0,
    )
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      expect(
        (await new AxeBuilder({ page }).include('#router').analyze())
          .violations,
        scheme,
      ).toEqual([])
    }
  })
