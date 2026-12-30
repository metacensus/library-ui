import { test as base, type Page } from '@playwright/test'

export * from '@playwright/test'

/** Returns the harness to how it loaded, in the page, as `goto('/')` does
 *  for a page's own state: what the emulation set stays. */
export const fresh = async (page: Page) => {
  await page.evaluate(() => window.harness.reset())
  await page.keyboard.press('Tab')
  await page.evaluate(() => window.harness.settle())
}

/** Resets the harness, or loads it where the page has none: a test reloaded
 *  it, or left for another document. */
const freshOrLoad = async (page: Page) => {
  if (await page.evaluate(() => Boolean(window.harness))) await fresh(page)
  else await page.goto('/')
}

/** A spec file that imports `test` from here shares one page on the harness
 *  across its worker's tests, and opens it once: before each test the page
 *  is returned to its viewport and media, the mouse to the corner, and the
 *  harness to how it loaded. A file opts in only if none of its tests leaves
 *  what that misses: a clock, a route, an init script, an exposed function,
 *  a font, `test.use`, a patched global or an observer left watching, a key
 *  or button held, another address, or a delay that React Aria's warmed-up
 *  tooltips skip. */
export const test = base.extend<object, { shared: { page?: Page } }>({
  shared: [
    // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern, and this one has none
    async ({}, use) => {
      const shared: { page?: Page } = {}
      await use(shared)
      await shared.page?.context().close()
    },
    { scope: 'worker' },
  ],
  page: async (
    {
      browser,
      shared,
      viewport,
      colorScheme,
      reducedMotion,
      forcedColors,
      contrast,
    },
    use,
  ) => {
    let { page } = shared
    if (!page || page.isClosed()) {
      // The context takes the project's options, as the test's own would.
      page = shared.page = await (await browser.newContext()).newPage()
      await page.goto('/')
    } else {
      for (const other of page.context().pages())
        if (other !== page) await other.close()
      const size = page.viewportSize()
      if (
        viewport &&
        (size?.width !== viewport.width || size.height !== viewport.height)
      )
        await page.setViewportSize(viewport)
      await Promise.all([
        page.emulateMedia({
          media: null,
          colorScheme: colorScheme ?? 'light',
          reducedMotion: reducedMotion ?? 'no-preference',
          forcedColors: forcedColors ?? 'none',
          contrast: contrast ?? 'no-preference',
        }),
        page.mouse.move(0, 0),
      ])
      await freshOrLoad(page)
    }
    await use(page)
  },
})
