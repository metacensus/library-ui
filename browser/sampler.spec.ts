import { FAMILIES, FAMILY_OF } from '@metacensus/library-ui/families'
import { expect, test, type Page } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import { glob } from 'node:fs/promises'
import { join } from 'node:path'
import { exported, listed } from '../sampler/src/pages'
import { expectAccessible, screen, settled } from './review-desk'
import { expectSaidInWords } from './rules/words'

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
    expect(
      await page
        .locator('[title]:not(iframe)')
        .evaluateAll((elements) =>
          elements.map((element) => element.outerHTML.slice(0, 120)),
        ),
    ).toEqual([])

    // The sampler has two surfaces, the catalogue and the app, and no banner
    // to tell them apart.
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
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      )
    const unfold = () =>
      page
        .locator('main details:not([open]) > summary')
        .evaluateAll((summaries) =>
          summaries.forEach((summary) => (summary as HTMLElement).click()),
        )
    const controls = page.locator('main [data-sweep]')
    if (path === '/pdf-reader/') {
      await expect(controls.first()).toBeVisible()
    }
    const swept = await controls.all()
    if (path === '/pdf-reader/') expect(swept).not.toHaveLength(0)
    for (const control of [undefined, ...swept]) {
      await control?.check()
      await unfold()
      expect(
        await sideways(),
        'the page scrolls sideways at 375px',
      ).toBeLessThanOrEqual(0)
    }
  })
}

// The sampler has two surfaces, and neither is a page of the other's modes.
test('no built page is under /apps/ or /sketches/', () => {
  expect(pages.filter((path) => /^\/(apps|sketches)\//.test(path))).toEqual([])
})

test('/ links Review desk at /app/', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('link', { name: 'Review desk', exact: false }),
  ).toHaveAttribute('href', '/app/')
})

// One page of the catalogue, the home page and the frames, apart from the
// element pages their own specs check.
for (const path of ['/', '/frames/section-shell/']) {
  test(`${path} has no axe violation in light and dark`, async ({ page }) => {
    await page.goto(path)
    await expectAccessible(page)
  })
}

/** Each element's catalogue page, read from its source as the contract writes it. */
const sources = join(import.meta.dirname, '../sampler/src/pages')
const catalogue = readdirSync(sources)
  .filter((file) => file.endsWith('.astro') && file !== 'index.astro')
  .map((file) => {
    const source = readFileSync(join(sources, file), 'utf8')
    const element = listed(source)[0]!
    return {
      path: `/${file.slice(0, -'.astro'.length)}`,
      element,
      family: FAMILIES.find(({ id }) => id === FAMILY_OF[element])!.name,
      rule: exported(source, 'rule')!,
      sections: (['Variants', 'States'] as const).filter((heading) =>
        source.includes(`slot="${heading.toLowerCase()}"`),
      ),
    }
  })

for (const { path, element, family, rule, sections } of catalogue) {
  test(`${path} renders ${element}'s catalogue page, beside the catalogue`, async ({
    page,
  }) => {
    await page.goto(path)
    const main = page.locator('main')
    await expect(main.locator(':scope > h1')).toHaveText([element])
    await expect(main.locator(':scope > h1 + .family')).toHaveText(family)
    await expect(main.locator(':scope > .rule')).toHaveText(rule)
    await expect(main.locator(':scope > section > h2')).toHaveText(sections)
    for (const section of await main.locator(':scope > section').all()) {
      const examples = section.locator(':scope > section')
      expect(await examples.count()).toBeGreaterThan(0)
      await expect(examples.locator(':scope > h3')).toHaveCount(
        await examples.count(),
      )
    }

    const nav = page.getByRole('navigation', { name: 'Catalogue', exact: true })
    await expect(nav.locator('summary')).toHaveText(
      FAMILIES.map(({ name }) => name),
    )
    await expect(nav.locator('details[open] > summary')).toHaveText([family])
    await expect(nav.locator('[aria-current="page"]')).toHaveText([element])
    await expect(
      page.getByRole('navigation', { name: 'Sampler', exact: true }),
    ).toHaveCount(0)
  })
}

test('/ lists every catalogue page under its family, in FAMILIES order, by name', async ({
  page,
}) => {
  await page.goto('/')
  const families = page.locator('#elements > section')
  await expect(families.locator(':scope > h2')).toHaveText(
    FAMILIES.map(({ name }) => name),
  )
  for (const [i, { name }] of FAMILIES.entries()) {
    const pages = catalogue
      .filter(({ family }) => family === name)
      .sort((a, b) => a.element.localeCompare(b.element))
    const cards = families.nth(i).getByRole('link')
    await expect(cards.locator('h3')).toHaveText(
      pages.map(({ element }) => element),
    )
    for (const [j, { path, rule }] of pages.entries()) {
      await expect(cards.nth(j)).toHaveAttribute('href', path)
      await expect(cards.nth(j).locator('p')).toHaveText(rule)
    }
  }
})

test.describe('Review desk’s forest plot', () => {
  const plot = (page: Page) =>
    screen(page, 'evidence').getByRole('group', {
      name: /Odds ratio of each paper/,
    })

  test.beforeEach(async ({ page }) => {
    await page.goto('/app/#/topics/t-1/evidence')
    await expect(plot(page)).toBeVisible()
    await settled(page)
  })

  test('lists every paper’s odds ratio and interval in its table, and says the same in each mark', async ({
    page,
  }) => {
    await page.getByText('Show the data as a table').click()
    const rows = page.locator('.mc-chart-table table tbody tr')
    const marks = plot(page).locator('.mc-chart-mark')
    const count = await rows.count()
    expect(count).toBeGreaterThan(0)
    await expect(marks).toHaveCount(count)
    for (let i = 0; i < count; i++) {
      const [paper, ratio, ci] = await rows
        .nth(i)
        .locator('th, td')
        .allInnerTexts()
      await expectSaidInWords(marks.nth(i), [paper!, ratio!, ci!])
    }
    await expectAccessible(page)
  })

  test('keeps the plot 160px wide at 375px, and the page from scrolling sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    const width = await plot(page)
      .locator('svg')
      .evaluate((svg) => (svg as SVGSVGElement).width.baseVal.value)
    expect(width).toBeGreaterThanOrEqual(160)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)
  })
})

/** Waits for the network to settle, but never past what an assertion needs. */
async function idle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
}
