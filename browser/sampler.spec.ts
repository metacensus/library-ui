import { FAMILIES, FAMILY_OF } from '@metacensus/library-ui/families'
import { expect, test, type Page } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import { glob } from 'node:fs/promises'
import { join } from 'node:path'
import { exported, listed } from '../sampler/src/pages'
import { expectAccessible, screen, settled, sideways } from './review-desk'
import { expectFadeOnly, expectInstant, landed, stops } from './rules/motion'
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
    // A fold that closes as the viewport narrows past its breakpoint fades
    // out over its exit; the width is the page's once that ends.
    const unfold = async () => {
      await page
        .locator('main details:not([open]) > summary')
        .evaluateAll((summaries) =>
          summaries.forEach((summary) => (summary as HTMLElement).click()),
        )
      await landed(page)
    }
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

test('no built page is under /apps/ or /sketches/', () => {
  expect(pages.filter((path) => /^\/(apps|sketches)\//.test(path))).toEqual([])
})

/** A page's one-line export, read from its source under sampler/src/pages. */
const exportOf = (page: string, name: string) =>
  exported(
    readFileSync(
      join(import.meta.dirname, '../sampler/src/pages', page),
      'utf8',
    ),
    name,
  )!

test('/ leads to the Review desk once, by its one large button, and to both sheets in their own words', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.locator('a[href="/app/"]')).toHaveCount(1)
  await expect(page.locator('.mc-button-large')).toHaveCount(1)
  const desk = page.locator('.home-desk')
  await expect(desk.locator('h2')).toHaveText(
    exportOf('app/index.astro', 'title'),
  )
  await expect(desk.locator('p')).toHaveText(
    exportOf('app/index.astro', 'summary'),
  )
  await expect(
    desk.getByRole('link', { name: 'Open the Review desk' }),
  ).toHaveAttribute('href', '/app/')
  const sheets = page.locator('.home-sheets a')
  await expect(sheets).toHaveCount(2)
  for (const [i, dir] of ['ux-deep', 'ux-overhaul'].entries()) {
    await expect(sheets.nth(i)).toHaveAttribute('href', `/${dir}/`)
    await expect(sheets.nth(i).locator('h3')).toContainText(
      exportOf(`${dir}/index.astro`, 'title'),
    )
    await expect(sheets.nth(i).locator('p').first()).toHaveText(
      exportOf(`${dir}/index.astro`, 'summary'),
    )
  }
})

test.describe('the home’s finder', () => {
  const field = (page: Page) =>
    page.getByRole('searchbox', { name: 'Find an element' })
  const shown = (page: Page) =>
    page.locator('#elements li[data-search]:not([hidden]) h3')

  /** The pages a query matches, in the home's order: every word in the
   *  element's name, rule or family. */
  const matching = (query: string) =>
    ordered
      .filter(({ element, rule, family }) =>
        query
          .toLowerCase()
          .split(/\s+/)
          .every((word) =>
            `${element} ${rule} ${family}`.toLowerCase().includes(word),
          ),
      )
      .map(({ element }) => element)

  test('filters by name, by rule and by family, marks the words, and says the count', async ({
    page,
  }) => {
    await page.goto('/')
    for (const query of ['datatable', 'how loud', 'charts']) {
      await field(page).fill(query)
      const elements = matching(query)
      expect(elements.length, query).toBeGreaterThan(0)
      await expect(shown(page)).toHaveText(elements)
      if (query === 'datatable')
        await expect(shown(page).locator('mark')).toHaveText(['DataTable'])
      await expect(page.locator('.home-find [role="status"]')).toHaveText(
        `${elements.length} of ${catalogue.length} elements match`,
      )
    }
    const families = new Set(
      ordered
        .filter(({ element }) => matching('charts').includes(element))
        .map(({ family }) => family),
    )
    await expect(
      page.locator('#elements > .family:not([hidden]) > h2'),
    ).toHaveText([...families])
    await expect(
      page
        .getByRole('navigation', { name: 'Families' })
        .locator('a:not([data-none])'),
    ).toHaveCount(families.size)
  })

  test('keeps the query in ?q= across a reload, and Enter opens the first match', async ({
    page,
  }) => {
    await page.goto('/')
    await field(page).fill('tokens')
    await expect(page).toHaveURL(/\?q=tokens$/)
    await page.reload()
    await expect(field(page)).toHaveValue('tokens')
    await expect(shown(page)).toHaveText(matching('tokens'))
    await field(page).press('Escape')
    await expect(field(page)).toHaveValue('')
    await field(page).blur()
    await page.keyboard.press('/')
    await expect(field(page)).toBeFocused()
    await field(page).fill('tokens')
    await field(page).press('Enter')
    const first = ordered.find(
      ({ element }) => element === matching('tokens')[0],
    )!
    await expect(page).toHaveURL(new RegExp(`${first.path}/?$`))
  })

  test('shows the empty state for no match, whose action clears and focuses the field', async ({
    page,
  }) => {
    await page.goto('/')
    await field(page).fill('zzzz')
    await expect(page.locator('.home-empty')).toContainText(
      'No element matches “zzzz”',
    )
    await page.getByRole('button', { name: 'Clear the search' }).click()
    await expect(field(page)).toHaveValue('')
    await expect(field(page)).toBeFocused()
    await expect(page.locator('.home-empty')).toBeHidden()
    await expect(shown(page)).toHaveCount(catalogue.length)
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('/ shows every tile, and no finder', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('.home-find')).toBeHidden()
    await expect(page.locator('#elements .tile:visible')).toHaveCount(
      catalogue.length,
    )
  })

  test('/button/ shows every example, and none of the controls a script wires', async ({
    page,
  }) => {
    await page.goto('/button/')
    for (const control of [
      '.catalogue-find',
      '.catalogue-copy',
      '.catalogue-ground',
      '.example-flip',
    ])
      await expect(page.locator(control).first(), control).toBeHidden()
    expect(await page.locator('.example-stage:visible').count()).toBe(
      await page.locator('.example').count(),
    )
  })
})

test('the home’s top staggers in on a session’s first load only', async ({
  page,
}) => {
  const entering = page.locator('.home-enter')
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-enter', '')
  await page.goto('/')
  await expect(page.locator('html')).not.toHaveAttribute('data-enter')
  await expectInstant(entering)
})

test('after a key press the home’s entrance lands at once', async ({
  page,
}) => {
  // As a key pressed while the page loads sets it, before the first paint.
  await page.addInitScript(() => {
    sessionStorage.clear()
    const press = () => {
      if (!document.documentElement) return false
      document.documentElement.dataset.mcInput = 'key'
      return true
    }
    if (!press())
      new MutationObserver((_, observer) => {
        if (press()) observer.disconnect()
      }).observe(document, { childList: true })
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-enter', '')
  await expectInstant(page.locator('.home-enter'))
})

test('under both stops the home’s entrance only fades', async ({ page }) => {
  // A slow pace holds the entrance running while it is read.
  await page.addInitScript(() =>
    document.documentElement.style.setProperty('--mc-pace', '50'),
  )
  await page.goto('/')
  await stops(page, async (stop) => {
    await page.evaluate((stop) => {
      sessionStorage.clear()
      localStorage.setItem('mc-motion', stop === 'still' ? 'still' : '')
    }, stop)
    await page.reload()
    await expectFadeOnly(page.locator('.home-enter'))
  })
  await page.evaluate(() => localStorage.removeItem('mc-motion'))
})

// One page of the catalogue, the home page, the frames and the sheets, apart
// from the element pages their own specs check.
for (const path of [
  '/',
  '/button/',
  '/frames/section-shell/',
  '/ux-overhaul/',
  '/ux-deep/',
]) {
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

/** The catalogue in the home's order: by family, then by name. */
const ordered = [...catalogue].sort(
  (a, b) =>
    FAMILIES.findIndex(({ name }) => name === a.family) -
      FAMILIES.findIndex(({ name }) => name === b.family) ||
    a.element.localeCompare(b.element),
)

for (const [
  i,
  { path, element, family, rule, sections },
] of ordered.entries()) {
  test(`${path} renders ${element}'s catalogue page, beside the catalogue`, async ({
    page,
  }) => {
    await page.goto(path)
    const head = page.locator('main > header.catalogue-head')
    await expect(head.locator(':scope > .family + h1')).toHaveText([element])
    await expect(head.locator(':scope > .family')).toHaveText(family)
    await expect(head.locator(':scope > h1 + .rule')).toHaveText(rule)
    await expect(page.locator('main > section > h2')).toHaveText(sections)
    for (const section of await page.locator('main > section').all()) {
      const examples = section.locator(':scope > section.example')
      expect(await examples.count()).toBeGreaterThan(0)
      await expect(
        examples.locator(':scope > header.example-bar h3'),
      ).toHaveCount(await examples.count())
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

    const pager = page.locator(
      'nav.catalogue-pager[aria-label="More elements"]',
    )
    const neighbours = [
      ['Previous', ordered[i - 1]],
      ['Next', ordered[i + 1]],
    ].filter(([, neighbour]) => neighbour) as [
      string,
      (typeof ordered)[number],
    ][]
    await expect(pager.locator('.catalogue-pager-name')).toHaveText(
      neighbours.map(([way, { element }]) => `${way}: ${element}`),
    )
    await expect(pager.locator('a')).toHaveCount(neighbours.length)
    for (const [j, [, { path }]] of neighbours.entries())
      await expect(pager.locator('a').nth(j)).toHaveAttribute('href', path)
  })
}

const imports = (page: Page) =>
  page.locator('.catalogue-import code').innerText()

test('a catalogue page imports a bare name from the root, a pdf/ name from its entry, and a stylesheet for its effect', async ({
  page,
}) => {
  await page.goto('/button/')
  expect(await imports(page)).toBe(
    "import { Button, cn } from '@metacensus/library-ui'",
  )
  await page.goto('/pdf-reader/')
  expect(await imports(page)).toBe(
    [
      "import { PdfReader, configurePdf, findInPdf, pdfPageGeometry } from '@metacensus/library-ui/pdf'",
      "import '@metacensus/library-ui/pdf.css'",
    ].join('\n'),
  )
  await page.goto('/tokens-css/')
  expect(await imports(page)).toBe("import '@metacensus/library-ui/tokens.css'")
  // A mark's svg file has no import, so the line leaves it out.
  await page.goto('/meta-census-mark/')
  expect(await imports(page)).not.toContain('svg')
})

test('a catalogue page splits its props at each top-level ;, never inside brackets', async ({
  page,
}) => {
  const props = /^\s*props="([^"]*)"/m.exec(
    readFileSync(
      join(import.meta.dirname, '../sampler/src/pages/choice.astro'),
      'utf8',
    ),
  )![1]!
  await page.goto('/choice/')
  const lines = await page.locator('.catalogue-props code').allInnerTexts()
  expect(lines.join('; ')).toBe(props)
  expect(lines).toContain('multiple (list, cards; pills always)')
})

/** Picks a ground, by its segment, as a pointer does. */
const ground = (page: Page, name: string) =>
  page.locator('.catalogue-ground .mc-segment', { hasText: name }).click()

test('the ground control flips every stage at once, and holds across a navigation', async ({
  page,
}) => {
  await page.goto('/button/')
  const stages = page.locator('.example-stage')
  await ground(page, 'Dark')
  await expectInstant(stages)
  expect(
    await stages.evaluateAll((all) =>
      all.every((stage) => stage.classList.contains('dark')),
    ),
  ).toBe(true)
  await page.goto('/card/')
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
  await expect(page.locator('.example-stage').first()).toHaveClass(/\bdark\b/)

  // One example's own flip turns its stage alone.
  await ground(page, 'Page')
  await page.locator('.example-flip').first().click()
  await expect(
    page.locator('.example-stage.light, .example-stage.dark'),
  ).toHaveCount(1)
})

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
    expect(await sideways(page)).toBeLessThanOrEqual(0)
  })
})

/** Waits for the network to settle, but never past what an assertion needs. */
async function idle(page: Page) {
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
}
