import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Place } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'
import { expectSaidInWords } from './rules/words'

const sha = 'd'.repeat(64)
const source = { sha256: sha, title: 'A paper', cite: '2026 Example' }
const anchor: PdfAnchor = {
  '@context': 'http://www.w3.org/ns/anno.jsonld',
  type: 'Annotation',
  target: {
    source: { sha256: sha },
    selector: [
      {
        type: 'PdfQuadSelector',
        quads: [{ page: 2, points: [0, 0, 1, 0, 1, 1, 0, 1] }],
      },
      {
        type: 'TextQuoteSelector',
        exact: 'odds of severe toxicity',
        prefix: 'about three times the ',
        suffix: ' in carriers',
      },
    ],
  },
}

// Each place the Excerpt shows, and what it says.
const places: { id: string; place: Place; said: string[] }[] = [
  {
    id: 'quote',
    place: { id: 'q', source: sha, anchor },
    said: [
      'about three times the',
      'odds of severe toxicity',
      'in carriers',
      'Exact',
      '2026 Example',
      'p. 2',
    ],
  },
  {
    id: 'region',
    place: {
      id: 'r',
      source: sha,
      page: 3,
      describes: 'Figure 1, the forest plot',
    },
    said: ['Figure 1, the forest plot', 'p. 3'],
  },
  {
    id: 'page',
    place: { id: 'p', source: sha, page: 2, quote: 'median follow-up' },
    said: [
      'Only page 2 was found, not the words',
      'median follow-up',
      'Page 2 only',
      'p. 2',
    ],
  },
  {
    id: 'missing',
    place: { id: 'm', source: sha, quote: 'deaths' },
    said: ['Nothing in this paper matches', 'deaths', 'Not found', 'no page'],
  },
]

const mount = (page: Page, width = '40rem') =>
  page.evaluate(
    ({ places, source, width }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          { style: { width } },
          h('h1', null, 'Excerpt'),
          ...places.map(({ id, place }) =>
            h(
              ui.Excerpt,
              { key: id, id, place, source },
              id === 'quote'
                ? h(ui.Attribution, {
                    steps: [
                      {
                        kind: 'made',
                        actor: { kind: 'tool', name: 'extractor v3' },
                        at: '2026-11-30T08:12:00Z',
                        verb: 'Found',
                      },
                    ],
                  })
                : undefined,
            ),
          ),
        ),
      )
    },
    { places, source, width },
  )

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('each place says its words, how it landed and where it is, in words', async ({
  page,
}) => {
  await mount(page)
  for (const { id, said } of places) {
    const figure = page.locator(`figure#${id}`)
    await expectSaidInWords(figure, said)
    await expect(figure.locator('figcaption')).toBeVisible()
  }
})

test('the words sought sit in the sentence, in the primary ink and not bold', async ({
  page,
}) => {
  await mount(page)
  for (const [id, sought] of [
    ['page', 'median follow-up'],
    ['missing', 'deaths'],
  ] as const) {
    const q = page.locator(`figure#${id} p.mc-excerpt-said q`)
    await expect(q).toHaveText(sought)
    const { ink, weight } = await q.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--mc-ink)'
      document.body.append(probe)
      return {
        ink: [getComputedStyle(el).color, getComputedStyle(probe).color],
        weight: getComputedStyle(el).fontWeight,
      }
    })
    expect(ink[0]).toBe(ink[1])
    expect(weight).toBe('400')
  }
})

test('each badge word is the app’s', async ({ page }) => {
  await page.evaluate(
    ({ places, source }) => {
      const { ui, h, mount } = window.harness
      const words = {
        badgeExactLabel: 'Exacto',
        badgeApproximateLabel: 'Aproximado',
        badgePageLabel: 'Solo la página {page}',
        badgeMissingLabel: 'No hallado',
      }
      return mount(
        h(
          'main',
          null,
          ...places.map(({ id, place }) =>
            h(ui.Excerpt, { key: id, id, place, source, ...words }),
          ),
          h(ui.Excerpt, {
            id: 'lowered',
            place: places[0]!.place,
            source,
            resolution: 'approximate',
            ...words,
          }),
        ),
      )
    },
    { places, source },
  )
  const badge = (id: string) =>
    page.locator(`figure#${id} figcaption .mc-status-chip`)
  await expect(badge('quote')).toHaveText('Exacto')
  await expect(badge('lowered')).toHaveText('Aproximado')
  await expect(badge('page')).toHaveText('Solo la página 2')
  await expect(badge('missing')).toHaveText('No hallado')
})

test('the quote reads at the regular weight on the purple tint, its context in the secondary ink trailing off', async ({
  page,
}) => {
  await mount(page)
  const ink = (selector: string) =>
    page
      .locator(`figure#quote ${selector}`)
      .first()
      .evaluate((el) => getComputedStyle(el).color)
  const [quote, context, primary, secondary] = [
    await ink('.mc-excerpt-quote'),
    await ink('.mc-excerpt-context'),
    await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--mc-tint-purple-ink)'
      document.body.append(probe)
      return getComputedStyle(probe).color
    }),
    await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--mc-ink-secondary)'
      document.body.append(probe)
      return getComputedStyle(probe).color
    }),
  ]
  expect(quote).toBe(primary)
  expect(context).toBe(secondary)
  const q = page.locator('figure#quote .mc-excerpt-quote')
  await expect(q).toHaveCSS('font-weight', '400')
  const [fill, tint] = await q.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.background = 'var(--mc-tint-purple-fill)'
    document.body.append(probe)
    return [
      getComputedStyle(el).backgroundColor,
      getComputedStyle(probe).backgroundColor,
    ]
  })
  expect(fill).toBe(tint)
  const trails = await page
    .locator('figure#quote .mc-excerpt-context')
    .evaluateAll((els) => [
      getComputedStyle(els[0]!, '::before').content,
      getComputedStyle(els.at(-1)!, '::after').content,
    ])
  expect(trails).toEqual(['"…"', '"…"'])
})

test('a 3px rule at its start says how it landed: solid accent, solid caution, dashed caution, dotted problem', async ({
  page,
}) => {
  await mount(page)
  const rule = (id: string) =>
    page.locator(`figure#${id}`).evaluate((el) => {
      const style = getComputedStyle(el)
      const probe = (color: string) => {
        const span = document.createElement('span')
        span.style.color = color
        el.append(span)
        const said = getComputedStyle(span).color
        span.remove()
        return said
      }
      const tone = {
        [probe('var(--mc-line-accent)')]: 'accent',
        [probe('var(--mc-tone-caution-ink)')]: 'caution',
        [probe('var(--mc-tone-problem-ink)')]: 'problem',
      }
      return `${style.borderInlineStartWidth} ${style.borderInlineStartStyle} ${tone[style.borderInlineStartColor] ?? style.borderInlineStartColor}`
    })
  expect(await rule('quote')).toBe('3px solid accent')
  expect(await rule('page')).toBe('3px dashed caution')
  expect(await rule('missing')).toBe('3px dotted problem')
  await page.evaluate(() =>
    document
      .querySelector('figure#quote')!
      .setAttribute('data-resolution', 'approximate'),
  )
  expect(await rule('quote')).toBe('3px solid caution')
})

test('the children follow the caption', async ({ page }) => {
  await mount(page)
  const figure = page.locator('figure#quote')
  const order = await figure.evaluate((el) =>
    [...el.children].map((child) => child.tagName.toLowerCase()),
  )
  expect(order).toEqual(['blockquote', 'figcaption', 'div'])
  await expectSaidInWords(figure.locator('.mc-attribution'), [
    'Found by',
    'extractor v3',
  ])
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, 'auto')
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await mount(page)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations).toEqual([])
    },
  )
