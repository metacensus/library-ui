import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Evidence, Place } from '@metacensus/library-ui'
import { faded } from './rules/fade.js'
import { landed } from './rules/motion.js'
import { expectSaidInWords } from './rules/words.js'
import { annotation, anchor, corpus, sha256 } from './targets.js'
import {
  answering,
  baseURL,
  expectAccessible,
  screen,
  settled,
} from './review-desk'

type Target = { page: number; points: number[]; text: string }

function paper(name: string) {
  const bytes = readFileSync(join(corpus, `${name}.pdf`))
  const { targets } = JSON.parse(
    readFileSync(join(corpus, `${name}.json`), 'utf8'),
  ) as { targets: Target[] }
  return { url: `/corpus/${name}.pdf`, sha256: sha256(bytes), targets }
}

const [one, hyphens, two] = ['edition-1', 'hyphens', 'edition-2'].map(
  paper,
) as [
  ReturnType<typeof paper>,
  ReturnType<typeof paper>,
  ReturnType<typeof paper>,
]

const quoted = (
  { sha256 }: typeof one,
  { page, points, text }: Target,
  exact = text,
) =>
  annotation(
    sha256,
    { type: 'PdfQuadSelector' as const, quads: [{ page, points }] },
    { type: 'TextQuoteSelector' as const, exact, prefix: '', suffix: '' },
  )

const source = (file: typeof one, title: string, cite: string) => ({
  sha256: file.sha256,
  title,
  cite,
  pdf: { url: file.url, sha256: file.sha256 },
})

const at = (id: string, file: typeof one, target: number): Place => ({
  id,
  source: file.sha256,
  anchor: quoted(file, file.targets[target]!),
})

// Edition 2 reanchors edition 1's first target, and lacks the sentence the
// second place was anchored on, though the app says both are exact.
const evidence: Evidence = {
  sources: [
    source(one, 'Edition one', '2026 One'),
    source(hyphens, 'Hyphens', '2026 Hyphens'),
    source(two, 'Edition two', '2026 Two'),
  ],
  places: [
    at('a1', one, 0),
    at('a2', one, 1),
    at('b1', hyphens, 0),
    { id: 'page', source: one.sha256, page: 2, quote: 'pages' },
    { id: 'gone', source: one.sha256, quote: 'nothing' },
    {
      id: 'moved',
      source: two.sha256,
      resolution: 'exact',
      anchor: quoted(one, one.targets[0]!),
    },
    {
      id: 'dropped',
      source: two.sha256,
      resolution: 'exact',
      anchor: quoted(one, one.targets[1]!, 'a sentence edition two lacks'),
    },
  ],
  subjects: [
    { id: 'many', label: 'Many', text: 'three places' },
    { id: 'shared', text: 'A claim that cites the first place' },
    { id: 'pager', text: 'a page only' },
    { id: 'lost', text: 'nothing found' },
    { id: 'moves', text: 'a place that moved' },
    { id: 'drops', text: 'a place that went' },
  ],
  links: [
    { subject: 'many', place: 'a1', relation: 'supports' },
    { subject: 'many', place: 'a2', relation: 'supports' },
    { subject: 'many', place: 'b1', relation: 'supports' },
    { subject: 'shared', place: 'a1', relation: 'locates' },
    { subject: 'pager', place: 'page' },
    { subject: 'lost', place: 'gone' },
    { subject: 'moves', place: 'moved' },
    { subject: 'drops', place: 'dropped' },
  ],
}

/** `of` with `a2` cited by nothing, as `place` if given. */
const uncited = (place?: Place, of = evidence): Evidence => ({
  ...of,
  places: of.places.map((p) => (p.id === 'a2' && place ? place : p)),
  links: of.links.filter(({ place }) => place !== 'a2'),
})

/** A subject whose only place is a page of edition two. */
const twoPager: Evidence = {
  ...evidence,
  places: [
    ...evidence.places,
    { id: 'pager-two', source: two.sha256, page: 2, quote: 'pages' },
  ],
  subjects: [
    ...evidence.subjects,
    { id: 'pager-two', text: 'a page of edition two' },
  ],
  links: [...evidence.links, { subject: 'pager-two', place: 'pager-two' }],
}

let mounts = 0

/** Mounts an AuditLayout over `evidence` in `width` by `height`, `props` over its own. */
async function show(
  page: Page,
  { width = 1000, height = 700, of = evidence, props = {} } = {} as {
    width?: number
    height?: number
    of?: Evidence
    props?: object
  },
) {
  await page.evaluate(
    ({ evidence, width, height, props, key }) => {
      const { pdf, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          { key, style: { width, height } },
          h(pdf.AuditLayout, {
            evidence,
            label: 'The facts',
            level: 3,
            storageKey: `audit-${key}`,
            ...props,
          }),
        ),
      )
    },
    { evidence: of, width, height, props, key: ++mounts },
  )
}

const cards = (page: Page) => page.locator('.mc-audit-cards > li')
const card = (page: Page, text: string) => cards(page).filter({ hasText: text })
const showIn = (page: Page, text: string) =>
  card(page, text).getByRole('button', { name: 'Show in the paper' })
const strip = (page: Page) => page.locator('.mc-audit-strip')
const mark = (page: Page, id: string) => page.locator(`[data-mark="${id}"]`)
const cited = (page: Page) =>
  strip(page).getByRole('list', { name: 'Cited by' })
/** A mark's hit area sits under the text layer, which a pointer reaches through. */
const press = async (page: Page, id: string, by: 'click' | 'enter') => {
  if (by === 'enter') {
    await mark(page, id).focus()
    return page.keyboard.press('Enter')
  }
  const box = (await mark(page, id).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

const axe = async (page: Page) => {
  await faded(page)
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .disableRules(['aria-dialog-name'])
        .analyze()
    ).violations,
  ).toEqual([])
}

test('one Card per subject at the level, its tags each place’s MatchBadge, and every anchored place of the paper shown a quiet mark', async ({
  page,
}) => {
  await show(page)
  await expect(cards(page)).toHaveCount(6)
  await expect(cards(page).getByRole('heading', { level: 3 })).toHaveText([
    'Many: three places',
    'A claim that cites the first place',
    'a page only',
    'nothing found',
    'a place that moved',
    'a place that went',
  ])
  await expect(
    card(page, 'three places').locator('.mc-card-tags .mc-status-chip'),
  ).toHaveText(['Exact', 'Exact', 'Exact'])
  await expect(card(page, 'a page only').locator('.mc-status-chip')).toHaveText(
    'Page 2 only',
  )
  await expect(
    card(page, 'nothing found').locator('.mc-status-chip'),
  ).toHaveText('Not found')
  await expect(page.locator('.mc-paper-source')).toContainText('Edition one')
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(2)
  await expect(page.locator('.mc-pdf-mark.mc-pdf-underline')).toHaveCount(2)
  await expect(mark(page, 'a1')).toHaveAccessibleName(
    'Many, A claim that cites the first place',
  )
  await expect(mark(page, 'a2')).toHaveAccessibleName('Many')
  await expect(strip(page)).toContainText('Hover a card to light its places')
})

test('hovering or focusing a card fills its places and only its places', async ({
  page,
}) => {
  await show(page)
  const filled = page.locator('.mc-pdf-mark.mc-pdf-fill')
  await card(page, 'A claim that cites the first place').hover()
  await expect(filled).toHaveCount(1)
  await expect(mark(page, 'a1')).toHaveClass(/mc-pdf-fill/)
  await card(page, 'three places').hover()
  await expect(filled).toHaveCount(2)
  await page.mouse.move(1, 1)
  await expect(filled).toHaveCount(0)
  await showIn(page, 'A claim that cites the first place').focus()
  await expect(filled).toHaveCount(1)
  await expect(mark(page, 'a2')).toHaveClass(/mc-pdf-underline/)
  await showIn(page, 'a page only').focus()
  await expect(filled).toHaveCount(0)
})

test('"Show in the paper" scrolls to its first located place and activates it, with its Excerpt and what cites it', async ({
  page,
}) => {
  await show(page)
  await showIn(page, 'three places').click()
  await expect(showIn(page, 'three places')).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(card(page, 'three places')).toHaveClass(/mc-audit-open/)
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'Many: three places',
  )
  await expect(mark(page, 'a1')).toHaveAttribute('aria-current', 'true')
  await expect(mark(page, 'a1')).toBeInViewport()
  await expect(mark(page, 'a1')).toHaveClass(/mc-pdf-fill/)
  await expect(strip(page).locator('figure.mc-excerpt q')).toHaveText('final')
  await expect(cited(page).getByRole('listitem')).toHaveCount(2)
  await expect(page.locator('.mc-audit-cited')).toHaveCount(2)
})

test('a page-only subject says so above the paper and scrolls to the page; one with nothing says so and the paper stays', async ({
  page,
}) => {
  await show(page)
  await showIn(page, 'a page only').click()
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'Only page 2 is known for a page only.',
  )
  await expect(page.locator('.mc-pdf-slot').nth(1)).toBeInViewport()
  await expect(page.locator('.mc-pdf-mark[aria-current]')).toHaveCount(0)
  await expect(strip(page).locator('.mc-excerpt')).toHaveCount(0)
  await showIn(page, 'nothing found').click()
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'Nothing in the paper is known for nothing found.',
  )
  await expect(page.locator('.mc-pdf-slot').nth(1)).toBeInViewport()
})

test('a subject whose first located place is in another paper switches to it', async ({
  page,
}) => {
  await show(page, {
    of: {
      ...evidence,
      links: evidence.links.filter(
        ({ place }) => place !== 'a1' && place !== 'a2',
      ),
    },
  })
  await showIn(page, 'three places').click()
  await expect(page.locator('.mc-paper-source')).toContainText('Hyphens')
  await expect(mark(page, 'b1')).toHaveAttribute('aria-current', 'true')
  await expect(mark(page, 'b1')).toBeInViewport()
})

for (const by of ['click', 'enter'] as const)
  test(`a mark activated by ${by} shows its Excerpt and "Cited by", outlines the cards that cite it, and a row opens that subject’s card`, async ({
    page,
  }) => {
    await show(page)
    await press(page, 'a1', by)
    await expect(mark(page, 'a1')).toHaveAttribute('aria-current', 'true')
    await expect(strip(page).locator('figure.mc-excerpt q')).toHaveText('final')
    await expect(cited(page)).toContainText('Many')
    await expect(cited(page)).toContainText(
      'A claim that cites the first place',
    )
    await expect(page.locator('.mc-audit-cited')).toHaveCount(2)
    await expect(card(page, 'three places')).toHaveClass(/mc-audit-cited/)
    await expect(card(page, 'a page only')).not.toHaveClass(/mc-audit-cited/)
    await expect(page.locator('.mc-audit-open')).toHaveCount(0)
    await expect(strip(page).locator('[aria-live] p')).toHaveText(
      'final: cited by 2',
    )
    await cited(page)
      .getByRole('button', { name: 'A claim that cites the first place' })
      .click()
    await expect(
      showIn(page, 'A claim that cites the first place'),
    ).toBeFocused()
    await expect(
      showIn(page, 'A claim that cites the first place'),
    ).toHaveAttribute('aria-current', 'true')
    await expect(strip(page).locator('[aria-live] p')).toHaveText(
      'A claim that cites the first place',
    )
    await expect(
      cited(page).getByRole('button', {
        name: 'A claim that cites the first place',
      }),
    ).toHaveAttribute('aria-current', 'true')
  })

test('an uncited mark is named in words that say nothing cites it, never its id, and pressing it says so', async ({
  page,
}) => {
  const { page: on, points, text } = one.targets[1]!
  const places: [Place | undefined, string][] = [
    [undefined, text],
    [
      {
        id: 'a2',
        source: one.sha256,
        describes: 'A chart of doses',
        anchor: anchor(one.sha256, on, points),
      },
      'A chart of doses',
    ],
    [
      { id: 'a2', source: one.sha256, anchor: anchor(one.sha256, on, points) },
      `Place on page ${on}`,
    ],
  ]
  for (const [place, words] of places) {
    await show(page, { of: uncited(place) })
    const name = `${words}: cited by nothing`
    await expect(mark(page, 'a2')).toHaveAccessibleName(name)
    await expectSaidInWords(mark(page, 'a2'), 'cited by nothing')
    await expect(mark(page, 'a1')).toHaveAccessibleName(
      'Many, A claim that cites the first place',
    )
    await press(page, 'a2', 'enter')
    await expect(strip(page).locator('[aria-live] p')).toHaveText(name)
    await expect(cited(page)).toHaveCount(0)
  }
})

test('a page-only subject in a second paper shows it, and its badges lower there', async ({
  page,
}) => {
  await show(page, { of: twoPager })
  await expect(page.locator('.mc-paper-source')).toContainText('Edition one')
  await showIn(page, 'a page of edition two').click()
  await expect(page.locator('.mc-paper-source')).toContainText('Edition two')
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'Only page 2 is known for a page of edition two.',
  )
  await expect(
    card(page, 'a place that moved').locator('.mc-status-chip'),
  ).toHaveText('Approximate')
  await expect(
    card(page, 'a place that went').locator('.mc-status-chip'),
  ).toHaveText('Page 2 only')
  await expect(page.locator('.mc-pdf-slot').nth(1)).toBeInViewport()
})

test('a subject nothing locates leaves the paper that was shown', async ({
  page,
}) => {
  await show(page, { of: twoPager })
  await showIn(page, 'a place that moved').click()
  await expect(page.locator('.mc-paper-source')).toContainText('Edition two')
  await press(page, 'moved', 'enter')
  await expect(mark(page, 'moved')).toHaveAttribute('aria-current', 'true')
  await showIn(page, 'nothing found').click()
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'Nothing in the paper is known for nothing found.',
  )
  await expect(page.locator('.mc-paper-source')).toContainText('Edition two')
  await showIn(page, 'three places').click()
  await expect(page.locator('.mc-paper-source')).toContainText('Edition one')
  await showIn(page, 'a page of edition two').click()
  await showIn(page, 'nothing found').click()
  await expect(page.locator('.mc-paper-source')).toContainText('Edition two')
})

test('a place the reader reanchors or orphans lowers its card’s badge', async ({
  page,
}) => {
  await show(page, { props: { source: two.sha256 } })
  await expect(page.locator('.mc-paper-source')).toContainText('Edition two')
  await expect(
    card(page, 'a place that moved').locator('.mc-status-chip'),
  ).toHaveText('Approximate')
  await expect(
    card(page, 'a place that went').locator('.mc-status-chip'),
  ).toHaveText('Page 2 only')
  await expect(mark(page, 'moved')).toHaveCount(1)
  await showIn(page, 'a place that went').click()
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'Only page 2 is known for a place that went.',
  )
  await expect(page.locator('.mc-pdf-slot').nth(1)).toBeInViewport()
})

test('one aria-live element holds the line above the paper', async ({
  page,
}) => {
  await show(page)
  await expect(strip(page).locator('[aria-live]')).toHaveCount(1)
  const now = strip(page).locator('[aria-live]')
  await expect(now).toHaveAttribute('aria-live', 'polite')
  await expect(now).toHaveAttribute('aria-atomic', 'true')
})

test('its words, and Excerpt’s and SourceRef’s, are the app’s', async ({
  page,
}) => {
  await show(page, {
    props: {
      hintLabel: 'Pasa el cursor.',
      showLabel: 'Mostrar',
      citedLabel: 'Citado por',
      knownPageLabel: 'Solo la página {page} de {subject}.',
      knownNothingLabel: 'Nada de {subject}.',
      markLabel: '{place}, {count} la citan.',
      uncitedLabel: '{place}, nadie la cita.',
      placeLabel: 'Lugar de la página {page}',
      badgeExactLabel: 'Exacto',
    },
  })
  await expect(strip(page)).toContainText('Pasa el cursor.')
  await expect(
    card(page, 'three places').locator('.mc-status-chip').first(),
  ).toHaveText('Exacto')
  await card(page, 'a page only')
    .getByRole('button', { name: 'Mostrar' })
    .click()
  await expect(strip(page)).toContainText('Solo la página 2 de a page only.')
  await card(page, 'nothing found')
    .getByRole('button', { name: 'Mostrar' })
    .click()
  await expect(strip(page)).toContainText('Nada de nothing found.')
  await card(page, 'three places')
    .getByRole('button', { name: 'Mostrar' })
    .click()
  await expect(
    strip(page).getByRole('list', { name: 'Citado por' }),
  ).toBeVisible()
  await press(page, 'a1', 'enter')
  await expect(strip(page).locator('[aria-live] p')).toHaveText(
    'final, 2 la citan.',
  )
})

test('its words for an uncited mark are the app’s', async ({ page }) => {
  await show(page, {
    of: uncited({
      id: 'a2',
      source: one.sha256,
      anchor: anchor(one.sha256, one.targets[1]!.page, one.targets[1]!.points),
    }),
    props: {
      uncitedLabel: '{place}, nadie la cita.',
      placeLabel: 'Lugar de la página {page}',
    },
  })
  await expect(mark(page, 'a2')).toHaveAccessibleName(
    `Lugar de la página ${one.targets[1]!.page}, nadie la cita.`,
  )
})

test('a source with no pdf shows words in place of the paper', async ({
  page,
}) => {
  await show(page, {
    of: {
      ...evidence,
      sources: evidence.sources.map(({ sha256, title, cite }) => ({
        sha256,
        title,
        cite,
      })),
    },
  })
  await showIn(page, 'three places').click()
  await expect(page.locator('.mc-paper')).toContainText(
    'No copy of this paper to show',
  )
  await expect(page.locator('.mc-pdf-reader')).toHaveCount(0)
})

test.describe('at 375px', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  const drawer = (page: Page) => page.getByRole('dialog', { name: 'The paper' })

  test('"Show in the paper" opens a Drawer, and closing it by its button or Escape returns focus there', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    await expect(page.locator('.mc-split')).toHaveCount(0)
    for (const close of ['button', 'escape'] as const) {
      const opener = showIn(page, 'three places')
      await opener.click()
      await expect(drawer(page)).toBeVisible()
      await expect(drawer(page).locator('[aria-live] p')).toHaveText(
        'Many: three places',
      )
      await expect(mark(page, 'a1')).toBeInViewport()
      if (close === 'button')
        await page.getByRole('button', { name: 'Close' }).click()
      else await page.keyboard.press('Escape')
      await expect(drawer(page)).toBeHidden()
      await expect(opener).toBeFocused()
      // React Aria's own restore settles a frame later: it takes nothing back.
      await page.evaluate(
        () => new Promise((resolve) => setTimeout(resolve, 300)),
      )
      await expect(opener).toBeFocused()
    }
  })

  test('a backlink in the Drawer opens its subject there, and closing returns focus to the card that opened it', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    const opener = showIn(page, 'three places')
    await opener.click()
    await cited(page)
      .getByRole('button', { name: 'A claim that cites the first place' })
      .click()
    await expect(drawer(page)).toBeVisible()
    const line = drawer(page).locator('[aria-live] p')
    await expect(line).toHaveText('A claim that cites the first place')
    await expect(line).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toBeHidden()
    await expect(opener).toBeFocused()
    await expect(
      showIn(page, 'A claim that cites the first place'),
    ).toHaveAttribute('aria-current', 'true')
  })

  test('a backlink’s preview opened in the Drawer shows above it', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    await showIn(page, 'three places').click()
    await expect(drawer(page)).toBeVisible()
    await page.mouse.move(1, 1)
    await cited(page)
      .getByRole('button', { name: 'A claim that cites the first place' })
      .hover()
    const preview = page.locator('.mc-source-ref-preview')
    await expect(preview).toBeVisible()
    await landed(page)
    // The top layer paints the dialog over anything outside it: the preview
    // is on top only where it sits in the dialog's layer.
    expect(
      await preview.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const hit = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        )
        return el.contains(hit)
      }),
    ).toBe(true)
  })

  test('the page does not scroll sideways, the Drawer shut or open', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
    expect(await sideways()).toBe(false)
    await showIn(page, 'three places').click()
    await expect(drawer(page)).toBeVisible()
    expect(await sideways()).toBe(false)
    await press(page, 'a1', 'enter')
    await expect(drawer(page).locator('[aria-live] p')).toHaveText(
      'final: cited by 2',
    )
    expect(await sideways()).toBe(false)
  })

  test('widening with the Drawer open closes it and shows the same subject beside the cards', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    await showIn(page, 'three places').click()
    await expect(drawer(page)).toBeVisible()
    await page.setViewportSize({ width: 1200, height: 800 })
    await page.evaluate(() => {
      document.querySelector('main')!.style.width = '1000px'
    })
    await expect(drawer(page)).toHaveCount(0)
    await expect(page.locator('.mc-split')).toBeVisible()
    await expect(strip(page).locator('[aria-live] p')).toHaveText(
      'Many: three places',
    )
  })
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, with a subject open and with the Drawer open`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await show(page)
      await axe(page)
      await showIn(page, 'three places').click()
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe(page)
      await press(page, 'a1', 'enter')
      await axe(page)
      await page.setViewportSize({ width: 375, height: 812 })
      await show(page, { width: 343, height: 600 })
      await showIn(page, 'three places').click()
      await expect(
        page.getByRole('dialog', { name: 'The paper' }),
      ).toBeVisible()
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe(page)
      await press(page, 'a1', 'enter')
      await expect(mark(page, 'a1')).toHaveAttribute('aria-current', 'true')
      await axe(page)
    },
  )

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, on the page-only and nothing-known strips`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await show(page)
      for (const text of ['a page only', 'nothing found']) {
        await showIn(page, text).click()
        await expect(strip(page).locator('[aria-live] p')).toContainText(text)
        await axe(page)
      }
    },
  )

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, on an uncited mark’s line and a paper kept`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await show(page, { of: uncited(undefined, twoPager) })
      await press(page, 'a2', 'enter')
      await expect(strip(page).locator('[aria-live] p')).toContainText(
        'cited by nothing',
      )
      await axe(page)
      await showIn(page, 'a page of edition two').click()
      await expect(page.locator('.mc-paper-source')).toContainText(
        'Edition two',
      )
      await axe(page)
      await showIn(page, 'nothing found').click()
      await expect(page.locator('.mc-paper-source')).toContainText(
        'Edition two',
      )
      await axe(page)
    },
  )

test.describe('in Review desk', () => {
  test.use({ baseURL })
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a claim shows in the paper beside its card', async ({ page }) => {
    await page.goto('/app/#/topics/t-1/audit')
    await expect(screen(page, 'audit')).toBeVisible()
    const claim = /2026 Example enrolled 1,284 or 1,248 participants/
    const showing = page
      .getByRole('listitem')
      .filter({ hasText: claim })
      .getByRole('button', { name: 'Show in the paper' })
      .first()
    await showing.click()
    await expect(showing).toHaveAttribute('aria-current', 'true')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: claim }).first(),
    ).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })
})
