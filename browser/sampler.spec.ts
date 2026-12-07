import AxeBuilder from '@axe-core/playwright'
import { FAMILIES, FAMILY_OF } from '@metacensus/library-ui/families'
import { expect, test, type Page } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import { glob } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchSample, percent, regionRates } from '../sampler/src/app/sample'
import { exported, listed, modeOf } from '../sampler/src/pages'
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

    // The app brings its own chrome, and names no mode.
    if (path !== '/app/') {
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
    }

    await page.setViewportSize({ width: 375, height: 812 })
    // Each control marked `data-sweep` is set, and a folded section opened,
    // before the width is measured: what they show is on the page too.
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      )
    for (const control of await page.locator('main [data-sweep]').all()) {
      await control.check()
      expect(
        await sideways(),
        'the page scrolls sideways at 375px',
      ).toBeLessThanOrEqual(0)
    }
    await page
      .locator('main details:not([open]) > summary')
      .evaluateAll((summaries) =>
        summaries.forEach((summary) => (summary as HTMLElement).click()),
      )
    expect(
      await sideways(),
      'the page scrolls sideways at 375px',
    ).toBeLessThanOrEqual(0)
  })
}

// One page of each mode: the banner's own words meet WCAG in both schemes.
for (const path of ['/button', '/apps/survey-desk/', '/sketches/']) {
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

// The index lists the sketches the build made, or says there is none.
test('/sketches/ links each sketch page, or says there is none', async ({
  page,
}) => {
  const built = pages
    .filter((path) => path.startsWith('/sketches/') && path !== '/sketches/')
    .map((path) => path.replace(/(\.html|\/)$/, ''))
  await page.goto('/sketches/')
  const links = page.locator('main li > a')
  if (built.length === 0) {
    await expect(links).toHaveCount(0)
    await expect(page.locator('main')).toContainText(
      'There is no sketch to critique right now.',
    )
  } else {
    expect(
      await links.evaluateAll((anchors) =>
        anchors.map((a) => a.getAttribute('href')).sort(),
      ),
    ).toEqual(built)
  }
})

// The three modes differ in fill and in edge, so none is mistaken for another.
test('each mode’s banner differs in fill and in edge', async ({ page }) => {
  const looks: { fill: string; edge: string }[] = []
  for (const path of ['/button', '/apps/survey-desk/', '/sketches/']) {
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

test.describe('Survey desk’s forest plot', () => {
  const heading = 'Response rate by region, with 95% confidence interval'
  const plot = (page: Page) => page.getByRole('group', { name: heading })

  test.beforeEach(async ({ page }) => {
    await page.goto('/apps/survey-desk/#/surveys/s-1')
    await expect(plot(page)).toBeVisible()
  })

  test('lists every region’s rate and interval in its table, and says the same in each mark', async ({
    page,
  }) => {
    const { regions, national } = regionRates((await fetchSample()).surveys[0]!)
    const rows = [...regions, national]
    await page.getByText('Show the data as a table').click()
    const table = page.locator('.mc-chart-table table')
    await expect(table.locator('tbody th')).toHaveText(
      rows.map((r) => r.region),
    )
    await expect(table.locator('tbody tr')).toHaveCount(rows.length)
    const marks = plot(page).locator('.mc-chart-mark')
    await expect(marks).toHaveCount(rows.length)
    for (const [i, r] of rows.entries()) {
      await expect(table.locator('tbody tr').nth(i)).toContainText(
        `${percent(r.rate)}%${percent(r.low)}% to ${percent(r.high)}%`,
      )
      await expectSaidInWords(marks.nth(i), [
        r.region,
        `${percent(r.rate)}%`,
        `${percent(r.low)}% to ${percent(r.high)}%`,
      ])
    }
    await expect(page.locator('.app-rate-value')).toHaveCount(rows.length)
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, colorScheme).toEqual([])
    }
  })

  test('drops the value column at 375px, keeps the plot 160px wide and the page from scrolling sideways', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(page.locator('.app-rate-value')).toHaveCount(0)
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
