import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Evidence, Place } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf'
import { faded } from './rules/fade.js'
import { annotation, corpus, sha256 } from './targets.js'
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
    { id: 'page', source: one.sha256, page: 3, quote: 'pages' },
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

declare global {
  interface Window {
    /** What `onLanded` was told since the last `show`. */
    landings: object[]
    /** What `onSelect` was told since the last `show`, given `selects`, but
     *  one `again`. */
    selections: (PdfAnchor | null)[]
  }
}

let mounts = 0

/** Mounts a ReviewLayout over `evidence`, its work a list of refs in `width`
 *  by `height`, `props` over its own. */
async function show(
  page: Page,
  {
    width = 1000,
    height = 700,
    of = evidence,
    props = {},
    again = false,
    typed = false,
    aside = false,
    selects = false,
    above,
    bar = false,
  } = {} as {
    width?: number | string
    height?: number | string
    of?: Evidence
    props?: object
    /** Renders into the mount before, keeping its state. */
    again?: boolean
    /** Adds a field to the work, for what a reader types there. */
    typed?: boolean
    /** Adds an aside saying the landing open, with a ref to "a page only",
     *  over lines enough to scroll. */
    aside?: boolean
    /** Logs `onSelect` to `window.selections`. */
    selects?: boolean
    /** A CSS length of space above the layout. */
    above?: string
    /** Puts a top StickyBar above the layout. */
    bar?: boolean
  },
) {
  await page.evaluate(
    ({
      evidence,
      width,
      height,
      props,
      key,
      again,
      typed,
      aside,
      selects,
      above,
      bar,
    }) => {
      const { pdf, ui, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const refs = evidence.subjects.map(({ id, text }) =>
        h(
          'p',
          { key: id },
          'See ',
          h(ui.SourceRef, { evidence, subject: id, children: text }),
          ' in the paper.',
        ),
      )
      const landings: object[] = (window.landings = [])
      if (!again) window.selections = []
      const selections = selects && {
        onSelect: (anchor: PdfAnchor | null) => window.selections.push(anchor),
      }
      const asides: object = aside
        ? {
            asideLabel: 'The aside',
            aside: (open?: {
              subject: string
              place: string
              resolution: string
            }) =>
              h(
                'div',
                null,
                h(
                  'p',
                  { 'data-open': '' },
                  open
                    ? `${open.subject} at ${open.place}: ${open.resolution}`
                    : 'Nothing open',
                ),
                h(ui.SourceRef, {
                  evidence,
                  subject: 'pager',
                  children: 'the aside’s ref',
                }),
                ...Array.from({ length: 60 }, (_, i) =>
                  h('p', { key: i }, `Line ${i + 1}`),
                ),
              ),
          }
        : {}
      return mount(
        h(
          'main',
          { key, style: { width, height, marginTop: above } },
          bar && h(ui.StickyBar, { side: 'top', children: 'The bar' }),
          h(pdf.ReviewLayout, {
            evidence,
            label: 'The review',
            storageKey: `review-${key}`,
            children: h(
              'div',
              null,
              typed &&
                h(
                  'label',
                  null,
                  'Note ',
                  h('input', { type: 'text', 'data-same': '' }),
                ),
              ...refs,
            ),
            onLanded: (landing: object) => landings.push(landing),
            ...asides,
            ...selections,
            ...props,
          }),
        ),
      )
    },
    {
      evidence: of,
      width,
      height,
      props,
      key: again ? mounts : ++mounts,
      again,
      typed,
      aside,
      selects,
      above,
      bar,
    },
  )
}

const work = (page: Page) => page.getByRole('region', { name: 'The review' })
const ref = (page: Page, text: string | RegExp) =>
  work(page).getByRole('button', { name: text })
/** Opens by keyboard, as a preview a hover left may cover its neighbours. */
const open = async (page: Page, text: string) => {
  await ref(page, text).focus()
  await page.keyboard.press('Enter')
}
const strip = (page: Page) => page.locator('.mc-review-strip')
const steps = (page: Page) => page.locator('.mc-review-head')
const position = (page: Page) => page.locator('.mc-review-position')
const mark = (page: Page, id: string) => page.locator(`[data-mark="${id}"]`)
const scroller = (page: Page) => page.locator('.mc-pdf-scroll')

/** The first `n` anchors `onSelect` was given, once there are `n`. */
async function selected(page: Page, n: number) {
  const handle = await page.waitForFunction(
    (n) => window.selections.length >= n && window.selections,
    n,
  )
  return (await handle.jsonValue()) as (PdfAnchor | null)[]
}

/** Selects `text` where `within` first says it: by dragging over it, from
 *  just before its first character to just after its last, or else by the
 *  selection's own methods. */
async function select(
  page: Page,
  text: string,
  { within = '.mc-pdf-text > span', drag = false } = {},
) {
  const found = await page.waitForFunction(
    ({ text, within, drag }) => {
      const element = Array.from(document.querySelectorAll(within)).find((e) =>
        e.textContent!.includes(text),
      )
      if (!element) return
      const node = document
        .createTreeWalker(element, NodeFilter.SHOW_TEXT)
        .nextNode()!
      const at = node.textContent!.indexOf(text)
      if (!drag) {
        getSelection()!.setBaseAndExtent(node, at, node, at + text.length)
        return {}
      }
      const centre = (i: number) => {
        const range = document.createRange()
        range.setStart(node, at + i)
        range.setEnd(node, at + i + 1)
        const { left, top, width, height } = range.getBoundingClientRect()
        return [left + width / 2, top + height / 2] as const
      }
      const [x0, y] = centre(0)
      const [x1] = centre(text.length - 1)
      const pitch = (0.4 * (x1 - x0)) / (text.length - 1)
      return { from: [x0 - pitch, y], to: [x1 + pitch, y] }
    },
    { text, within, drag },
  )
  const { from, to } = (await found.jsonValue()) as {
    from?: [number, number]
    to?: [number, number]
  }
  if (!from || !to) return
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 4 })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('before anything is open, the pane holds the hint and the paper, with no marks', async ({
  page,
}) => {
  await show(page)
  await expect(strip(page)).toContainText(
    'Open an underlined reference to see where the paper says it.',
  )
  await expect(position(page)).toHaveText('')
  await expect(page.locator('.mc-pdf-reader')).toBeVisible()
  await expect(page.locator('.mc-paper-source')).toContainText('Edition one')
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(0)
})

test('opening a subject marks its places in the paper of its first, the current one heavier, scrolled to, with its Excerpt and "Also cited by"', async ({
  page,
}) => {
  await show(page)
  await ref(page, 'three places').click()
  await expect(strip(page).locator('.mc-review-subject')).toHaveText(
    'Many: three places',
  )
  await expect(position(page)).toHaveText('Place 1 of 3')
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(2)
  await expect(mark(page, 'a1')).toHaveAttribute('aria-current', 'true')
  await expect(mark(page, 'a2')).not.toHaveAttribute('aria-current')
  await expect(mark(page, 'a1')).toBeInViewport()
  await expect(mark(page, 'a1')).toHaveAccessibleName('Place 1 of 3')
  await expect(mark(page, 'a2')).toHaveAccessibleName('Place 2 of 3')
  await expect(ref(page, 'three places')).toHaveAttribute(
    'aria-current',
    'true',
  )
  const excerpt = strip(page).locator('figure.mc-excerpt')
  await expect(excerpt.locator('q')).toHaveText('final')
  await expect(excerpt).toContainText('2026 One')
  const also = strip(page).getByRole('list', { name: 'Also cited by' })
  await expect(also.getByRole('listitem')).toHaveCount(1)
  await expect(also).toContainText('A claim that cites the first place')
  await expect(also).toContainText('locates')
})

test('Next and Previous step through the places, switch paper where a place is in another source, and wrap', async ({
  page,
}) => {
  await show(page)
  await ref(page, 'three places').click()
  const next = steps(page).getByRole('button', { name: 'Next' })
  await next.click()
  await expect(position(page)).toHaveText('Place 2 of 3')
  await expect(mark(page, 'a2')).toHaveAttribute('aria-current', 'true')
  await expect(mark(page, 'a2')).toBeInViewport()
  await next.click()
  await expect(position(page)).toHaveText('Place 3 of 3')
  await expect(page.locator('.mc-paper-source')).toContainText('Hyphens')
  await expect(mark(page, 'b1')).toBeInViewport()
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(1)
  await expect(next).toBeEnabled()
  await next.click()
  await expect(position(page)).toHaveText('Place 1 of 3')
  await expect(page.locator('.mc-paper-source')).toContainText('Edition one')
  await expect(mark(page, 'a1')).toBeInViewport()
  await steps(page).getByRole('button', { name: 'Previous' }).click()
  await expect(position(page)).toHaveText('Place 3 of 3')
  await expect(page.locator('.mc-paper-source')).toContainText('Hyphens')
})

test('a place with only a page scrolls to it and draws no mark', async ({
  page,
}) => {
  await show(page)
  await ref(page, 'a page only').click()
  await expect(position(page)).toHaveText('Place 1 of 1')
  await expect(steps(page).getByRole('button')).toHaveCount(0)
  await expect(page.locator('.mc-pdf-slot').nth(2)).toBeInViewport()
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(0)
  await expect(strip(page).locator('.mc-status-chip')).toHaveText('Page 3 only')
})

test('a place not found scrolls nowhere and draws nothing', async ({
  page,
}) => {
  await show(page)
  await ref(page, 'nothing found').click()
  await expect(strip(page).locator('.mc-excerpt')).toContainText(
    'Nothing in this paper matches',
  )
  await expect(strip(page).locator('.mc-status-chip')).toHaveText('Not found')
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(0)
  await expect(page.locator('.mc-pdf-slot').first()).toBeInViewport()
  expect(await scroller(page).evaluate((el) => el.scrollTop)).toBe(0)
})

test('a place the reader reanchors or orphans lowers its badge in the Excerpt, and in its ref’s preview before it is opened', async ({
  page,
}) => {
  // The re-saved copy is the paper the pane shows first.
  const [first, second, third] = evidence.sources
  await show(page, { of: { ...evidence, sources: [third!, first!, second!] } })
  const preview = page.locator('.mc-source-ref-preview')
  const lowered = async (text: string, badge: string) => {
    await page.mouse.move(1, 1)
    await ref(page, text).hover()
    await expect(preview.locator('.mc-status-chip').first()).toHaveText(badge)
    await page.mouse.move(1, 1)
    await expect(preview).toBeHidden()
  }
  await lowered('a place that moved', 'Approximate')
  await lowered('a place that went', 'Page 2 only')
  await open(page, 'a place that moved')
  await expect(strip(page).locator('.mc-status-chip')).toHaveText('Approximate')
  await expect(page.locator('.mc-paper-source')).toContainText('Edition two')
  await expect(mark(page, 'moved')).toBeInViewport()
  await open(page, 'a place that went')
  await expect(strip(page).locator('.mc-status-chip')).toHaveText('Page 2 only')
  await expect(page.locator('.mc-pdf-mark')).toHaveCount(0)
  await expect(page.locator('.mc-pdf-slot').nth(1)).toBeInViewport()
})

test('a backlink opens its subject in the layout and moves focus to the subject line', async ({
  page,
}) => {
  await show(page)
  await ref(page, 'three places').click()
  await strip(page)
    .getByRole('button', { name: 'A claim that cites the first place' })
    .click()
  const line = strip(page).locator('.mc-review-subject')
  await expect(line).toHaveText('A claim that cites the first place')
  await expect(line).toBeFocused()
  await expect(position(page)).toHaveText('Place 1 of 1')
  await expect(ref(page, 'A claim that cites the first place')).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(
    strip(page).getByRole('list', { name: 'Also cited by' }),
  ).toContainText('three places')
})

test('the controlled open shows its subject', async ({ page }) => {
  await show(page, { props: { open: 'pager' } })
  await expect(strip(page).locator('.mc-review-subject')).toHaveText(
    'a page only',
  )
  await expect(position(page)).toHaveText('Place 1 of 1')
})

test('clearing the controlled open shows the hint, though a ref was activated while it held another subject', async ({
  page,
}) => {
  await show(page, { props: { open: 'pager' } })
  await ref(page, 'nothing found').click()
  await expect(strip(page).locator('.mc-review-subject')).toHaveText(
    'a page only',
  )
  await show(page, { again: true, props: { open: undefined } })
  await expect(strip(page).locator('.mc-review-subject')).toHaveCount(0)
  await expect(strip(page)).toContainText('Open an underlined reference')
  await expect(position(page)).toHaveText('')
})

test('one live wrapper holds the subject and its place, so two subjects at the same place announce differently', async ({
  page,
}) => {
  await show(page)
  const now = page.locator('.mc-review-now')
  await expect(strip(page).locator('[aria-live]')).toHaveCount(1)
  await expect(now).toHaveAttribute('aria-live', 'polite')
  await expect(now).toHaveAttribute('aria-atomic', 'true')
  await open(page, 'a page only')
  await expect(now).toHaveText('a page onlyPlace 1 of 1')
  await open(page, 'nothing found')
  await expect(now).toHaveText('nothing foundPlace 1 of 1')
})

test('a subject an app changes starts at its first place, when it comes back', async ({
  page,
}) => {
  await show(page, { props: { open: 'many' } })
  await steps(page).getByRole('button', { name: 'Next' }).click()
  await expect(position(page)).toHaveText('Place 2 of 3')
  await show(page, { again: true, props: { open: 'pager' } })
  await expect(position(page)).toHaveText('Place 1 of 1')
  await show(page, { again: true, props: { open: 'many' } })
  await expect(position(page)).toHaveText('Place 1 of 3')
  await expect(mark(page, 'a1')).toHaveAttribute('aria-current', 'true')
  await expect(mark(page, 'a1')).toBeInViewport()
})

test('its words, and Excerpt’s and SourceRef’s, are the app’s', async ({
  page,
}) => {
  await show(page, {
    props: {
      hintLabel: 'Abre una referencia.',
      positionLabel: 'Lugar {n} de {count}',
      nextLabel: 'Siguiente',
      previousLabel: 'Anterior',
      alsoCitedLabel: 'También citado por',
      badgeExactLabel: 'Exacto',
    },
  })
  await expect(strip(page)).toContainText('Abre una referencia.')
  await ref(page, 'three places').click()
  await expect(position(page)).toHaveText('Lugar 1 de 3')
  await expect(
    steps(page).getByRole('button', { name: 'Siguiente' }),
  ).toBeVisible()
  await expect(
    steps(page).getByRole('button', { name: 'Anterior' }),
  ).toBeVisible()
  await expect(
    strip(page).getByRole('list', { name: 'También citado por' }),
  ).toBeVisible()
  await expect(strip(page).locator('.mc-status-chip')).toHaveText('Exacto')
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
  await ref(page, 'three places').click()
  await expect(page.locator('.mc-paper')).toContainText(
    'No copy of this paper to show',
  )
  await expect(page.locator('.mc-pdf-reader')).toHaveCount(0)
  await expect(position(page)).toHaveText('Place 1 of 3')
})

const alone = (title: string): Evidence => ({
  sources: [source(one, title, '2026 Paper')],
  places: [],
  subjects: [],
  links: [],
})

test('a paper whose source holds a url loads in the pane and shows its title', async ({
  page,
}) => {
  await show(page, { of: alone('The paper') })
  await expect(page.locator('.mc-paper-source')).toContainText('The paper')
  await expect(page.locator('.mc-pdf-reader')).toHaveAttribute(
    'aria-busy',
    'false',
  )
  await expect(page.locator('.mc-pdf-slot').first()).toBeVisible()
  await expect(page.getByText('This PDF could not be shown.')).toHaveCount(0)
})

test('a paper whose url fails says so, and Retry loads it once the url answers', async ({
  page,
}) => {
  let answering = false
  await page.route(`**${one.url}`, (route) =>
    answering ? route.fallback() : route.fulfill({ status: 500 }),
  )
  await show(page, { of: alone('The paper') })
  await expect(page.getByText('This PDF could not be shown.')).toBeVisible()
  await expect(page.locator('.mc-paper-source')).toContainText('The paper')
  answering = true
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.locator('.mc-pdf-slot').first()).toBeVisible()
  await expect(page.getByText('This PDF could not be shown.')).toHaveCount(0)
})

test('the work keeps what was typed in it, and the same field, across the breakpoint and back', async ({
  page,
}) => {
  await show(page, { typed: true })
  const note = work(page).getByRole('textbox', { name: 'Note' })
  await note.fill('kept across')
  await note.evaluate((el) => (el.dataset.same = 'yes'))
  await ref(page, 'three places').click()
  await expect(page.getByRole('region', { name: 'The paper' })).toBeVisible()
  const width = (px: number) =>
    page.evaluate((px) => {
      document.querySelector('main')!.style.width = `${px}px`
    }, px)
  for (const [px, beside] of [
    [343, false],
    [1000, true],
  ] as const) {
    await width(px)
    await expect(page.getByRole('region', { name: 'The paper' })).toHaveCount(
      beside ? 1 : 0,
    )
    await expect(note).toHaveValue('kept across')
    await expect(note).toHaveAttribute('data-same', 'yes')
  }
  await expect(page.locator('.mc-review-subject')).toHaveText(
    'Many: three places',
  )
})

test('it tells where the reader found the place shown, once its paper is read, never as the declared one', async ({
  page,
}) => {
  const [first, second, third] = evidence.sources
  await show(page, { of: { ...evidence, sources: [third!, first!, second!] } })
  await open(page, 'a place that moved')
  const told = (place: string) =>
    page.evaluate(
      (place) =>
        window.landings.filter((l) => (l as { place: string }).place === place),
      place,
    )
  // Declared exact; edition two's reader finds it approximately.
  await expect
    .poll(() => told('moved'))
    .toEqual([{ subject: 'moves', place: 'moved', resolution: 'approximate' }])
  await open(page, 'a page only')
  await expect
    .poll(() => told('page'))
    .toEqual([{ subject: 'pager', place: 'page', resolution: 'page' }])
  expect(await told('moved')).toHaveLength(1)
})

test.describe('with an aside', () => {
  const pane = (page: Page, name: string) =>
    page.getByRole('region', { name, exact: true })
  const said = (page: Page) => pane(page, 'The aside').locator('[data-open]')
  /** Stacked, the aside holds more than a third of the split's height and is
   *  held to that third. */
  const expectThird = async (within: Locator) => {
    const [panes, aside] = await Promise.all([
      within.locator('.mc-review-sides > .mc-split-panes').boundingBox(),
      within
        .getByRole('region', { name: 'The aside', exact: true })
        .boundingBox(),
    ])
    expect(aside!.height).toBeCloseTo(panes!.height * 0.33, 0)
  }

  test('the paper and the aside are each one named pane, the aside after the paper, stacked under it while the two share under 40rem', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 800 })
    await show(page, { aside: true })
    for (const name of ['The review', 'The paper', 'The aside'])
      await expect(pane(page, name)).toHaveCount(1)
    const boxes = async () => {
      const [paper, aside] = await Promise.all(
        ['The paper', 'The aside'].map((name) =>
          pane(page, name).boundingBox(),
        ),
      )
      return { paper: paper!, aside: aside! }
    }
    let { paper, aside } = await boxes()
    expect(aside.y).toBeGreaterThanOrEqual(paper.y + paper.height)
    await expectThird(page.locator('main'))
    await page.evaluate(() => {
      document.querySelector('main')!.style.width = '1500px'
    })
    await expect
      .poll(async () => (await boxes()).aside.x)
      .toBeGreaterThanOrEqual(paper.x + 300)
    ;({ paper, aside } = await boxes())
    expect(aside.x).toBeGreaterThanOrEqual(paper.x + paper.width)
    expect(aside.y).toBe(paper.y)
  })

  test('the aside is drawn for nothing open, then for each place the paper shows', async ({
    page,
  }) => {
    await show(page, { aside: true })
    await expect(said(page)).toHaveText('Nothing open')
    await open(page, 'three places')
    await expect(said(page)).toHaveText('many at a1: exact')
    await steps(page).getByRole('button', { name: 'Next' }).click()
    await expect(said(page)).toHaveText('many at a2: exact')
    await open(page, 'a page only')
    await expect(said(page)).toHaveText('pager at page: page')
  })

  test('a ref in the aside opens its subject and moves focus to the subject line', async ({
    page,
  }) => {
    await show(page, { aside: true })
    await open(page, 'three places')
    await pane(page, 'The aside')
      .getByRole('button', { name: 'the aside’s ref' })
      .click()
    const line = strip(page).locator('.mc-review-subject')
    await expect(line).toHaveText('a page only')
    await expect(line).toBeFocused()
    await expect(said(page)).toHaveText('pager at page: page')
  })

  test('scrolling one pane leaves the others where they were', async ({
    page,
  }) => {
    await show(page, { aside: true })
    await open(page, 'three places')
    await expect(mark(page, 'a1')).toBeInViewport()
    const tops = () =>
      Promise.all(
        [
          work(page),
          scroller(page),
          pane(page, 'The paper'),
          pane(page, 'The aside'),
        ].map((el) => el.evaluate((el) => el.scrollTop)),
      )
    const before = await tops()
    await pane(page, 'The aside').evaluate((el) => (el.scrollTop = 200))
    expect(await tops()).toEqual([...before.slice(0, 3), 200])
    await scroller(page).evaluate((el) => (el.scrollTop += 100))
    const [, paper] = await tops()
    expect(paper).not.toBe(before[1])
    expect(await tops()).toEqual([before[0], paper, before[2], 200])
  })

  test('Tab reaches the work, its divider, the paper, its divider and the aside, in that order', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 800 })
    await show(page, { aside: true, width: 1500 })
    await work(page).focus()
    const stops: string[] = []
    for (let i = 0; i < 80 && !stops.includes('aside'); i++) {
      const stop = await page.evaluate(() => {
        const el = document.activeElement!
        if (el.matches('.mc-split-divider'))
          return `divider ${el.getAttribute('aria-label')}`
        if (el.matches('.mc-split-pane'))
          return el.getAttribute('aria-label') === 'The aside'
            ? 'aside'
            : `pane ${el.getAttribute('aria-label')}`
        return undefined
      })
      if (stop) stops.push(stop)
      await page.keyboard.press('Tab')
    }
    expect(stops).toEqual([
      'pane The review',
      'divider The review',
      'pane The paper',
      'divider The paper',
      'aside',
    ])
  })

  test('at 375px, the Drawer holds the paper, then the aside under it', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await show(page, { aside: true, width: 343, height: 600 })
    await expect(pane(page, 'The aside')).toHaveCount(0)
    await open(page, 'three places')
    const drawer = page.getByRole('dialog', { name: 'The paper' })
    await expect(drawer).toBeVisible()
    await expect(drawer.locator('[data-open]')).toHaveText('many at a1: exact')
    const [paper, aside] = await Promise.all(
      ['The paper', 'The aside'].map((name) =>
        drawer.getByRole('region', { name, exact: true }).boundingBox(),
      ),
    )
    expect(aside!.y).toBeGreaterThanOrEqual(paper!.y + paper!.height)
    await expectThird(drawer)
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      ),
    ).toBe(false)
  })
})

test.describe('onSelect', () => {
  test('a selection in the paper gives an anchor of the paper shown, its quads on its page and its words, and null once collapsed', async ({
    page,
  }) => {
    await show(page, { selects: true })
    const [target] = one.targets
    await select(page, target!.text, { drag: true })
    const [anchor] = await selected(page, 1)
    const { body, target: anchored } = anchor!
    expect(body).toBeUndefined()
    expect(anchored.source.sha256).toBe(one.sha256)
    expect(anchored.selector).toContainEqual(
      expect.objectContaining({
        type: 'TextQuoteSelector',
        exact: target!.text,
      }),
    )
    const quads = anchored.selector.flatMap((s) =>
      s.type === 'PdfQuadSelector' ? (s.quads as { page: number }[]) : [],
    )
    expect(new Set(quads.map((q) => q.page))).toEqual(new Set([target!.page]))
    await page.mouse.click(1, 1)
    expect(await selected(page, 2)).toEqual([anchor, null])
  })

  test('a selection in the strip gives nothing', async ({ page }) => {
    await show(page, { selects: true })
    await select(page, 'underlined reference', { within: '.mc-review-strip p' })
    expect(await page.evaluate(() => getSelection()!.toString())).toBe(
      'underlined reference',
    )
    // Waiting past the 250ms a selection settles in is the one way to show
    // nothing was given: the next selection would cancel the strip's.
    try {
      await expect(async () => {
        expect(
          await page.evaluate(() => window.selections),
          'window.selections gained an entry',
        ).not.toEqual([])
      }).not.toPass({ intervals: [50], timeout: 400 })
    } catch (error) {
      const selections = await page.evaluate(() => window.selections)
      throw new Error(`a selection arrived: ${JSON.stringify(selections)}`, {
        cause: error,
      })
    }
    await select(page, one.targets[0]!.text)
    const [anchor] = await selected(page, 1)
    expect(anchor!.target.source.sha256).toBe(one.sha256)
    expect(anchor!.target.selector).toContainEqual(
      expect.objectContaining({ exact: one.targets[0]!.text }),
    )
  })

  test('Next onto a place in another paper gives null', async ({ page }) => {
    await show(page, { selects: true, props: { open: 'many' } })
    await expect(mark(page, 'a1')).toBeInViewport()
    // Focused first and pressed by keyboard, so neither a focus move nor a
    // click collapses the selection before the switch.
    await steps(page).getByRole('button', { name: 'Next' }).focus()
    await select(page, one.targets[0]!.text)
    await selected(page, 1)
    await page.keyboard.press('Enter')
    await expect(position(page)).toHaveText('Place 2 of 3')
    expect(await page.evaluate(() => window.selections.length)).toBe(1)
    await page.keyboard.press('Enter')
    await expect(page.locator('.mc-paper-source')).toContainText('Hyphens')
    expect((await selected(page, 2))[1]).toBeNull()
  })
})

test.describe('at 375px', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  const drawer = (page: Page) => page.getByRole('dialog', { name: 'The paper' })

  test('activating a ref opens a Drawer holding the paper at the place, and closing it returns focus to the ref', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    await expect(page.getByRole('region', { name: 'The paper' })).toHaveCount(0)
    await expect(page.getByRole('separator')).toHaveCount(0)
    for (const activate of ['click', 'enter'] as const) {
      const opener = ref(page, 'three places')
      if (activate === 'click') await opener.click()
      else {
        await opener.focus()
        await page.keyboard.press('Enter')
      }
      await expect(drawer(page)).toBeVisible()
      await expect(drawer(page).locator('.mc-review-subject')).toHaveText(
        'Many: three places',
      )
      await expect(mark(page, 'a1')).toBeInViewport()
      await page.getByRole('button', { name: 'Close' }).click()
      await expect(drawer(page)).toBeHidden()
      await expect(opener).toBeFocused()
      await expect(opener).toHaveAttribute('aria-current', 'true')
      // React Aria's own restore settles a frame later: it takes nothing back.
      await page.evaluate(
        () => new Promise((resolve) => setTimeout(resolve, 300)),
      )
      await expect(opener).toBeFocused()
    }
  })

  test('closing the Drawer gives null for a selection in its paper', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600, selects: true })
    await ref(page, 'three places').click()
    await expect(drawer(page)).toBeVisible()
    await expect(mark(page, 'a1')).toBeInViewport()
    await select(page, one.targets[0]!.text)
    await selected(page, 1)
    await page.keyboard.press('Escape')
    await expect(drawer(page)).toBeHidden()
    expect((await selected(page, 2))[1]).toBeNull()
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
    await ref(page, 'three places').click()
    await expect(drawer(page)).toBeVisible()
    expect(await sideways()).toBe(false)
    await expect
      .poll(async () => {
        const box = await drawer(page).boundingBox()
        return box!.x + box!.width
      })
      .toBeLessThanOrEqual(375)
  })

  test('widening with the Drawer open closes it and shows the same subject beside the work', async ({
    page,
  }) => {
    await show(page, { width: 343, height: 600 })
    await ref(page, 'three places').click()
    await expect(drawer(page)).toBeVisible()
    await page.setViewportSize({ width: 1200, height: 800 })
    await page.evaluate(() => {
      document.querySelector('main')!.style.width = '1000px'
    })
    await expect(drawer(page)).toHaveCount(0)
    await expect(page.locator('.mc-split')).toBeVisible()
    await expect(page.locator('.mc-review-subject')).toHaveText(
      'Many: three places',
    )
  })
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, with a subject open, with an aside, and with the Drawer open, with and without one`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      const axe = async (within?: Locator) => {
        await faded(page)
        expect(
          (
            await new AxeBuilder({ page })
              .withTags([
                'wcag2a',
                'wcag2aa',
                'wcag21a',
                'wcag21aa',
                'wcag22aa',
              ])
              .disableRules(['aria-dialog-name'])
              .analyze()
          ).violations,
          String(within),
        ).toEqual([])
      }
      await show(page)
      await axe()
      await ref(page, 'three places').click()
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe()
      await show(page, { aside: true })
      await ref(page, 'three places').click()
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe()
      await page.setViewportSize({ width: 375, height: 812 })
      await show(page, { width: 343, height: 600 })
      await ref(page, 'three places').click()
      await expect(
        page.getByRole('dialog', { name: 'The paper' }),
      ).toBeVisible()
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe()
      await show(page, { width: 343, height: 600, aside: true })
      await ref(page, 'three places').click()
      await expect(
        page.getByRole('dialog', { name: 'The paper' }),
      ).toBeVisible()
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe()
    },
  )

test.describe('a paper reaching past the window', () => {
  const tall = { width: '100%', height: '80vh', aside: true }
  /** Where the window and the paper stand once both have stopped moving. */
  const still = async (page: Page) => {
    const at = () =>
      page.evaluate(() => [
        scrollX,
        scrollY,
        document.querySelector('.mc-pdf-scroll')!.scrollTop,
      ])
    let last: number[] = []
    let failed: unknown
    try {
      await expect
        .poll(
          async () => {
            const now = await at().then(
              (read) => ((failed = undefined), read),
              (error: unknown) => {
                failed = error
                throw error
              },
            )
            const rest = now.every((n, i) => n === last[i])
            last = now
            return rest
          },
          { intervals: [250], timeout: 10_000 },
        )
        .toBe(true)
    } catch (error) {
      if (failed !== undefined) throw failed
      throw new Error(
        `the window and the paper kept moving; last [scrollX, scrollY, paper scrollTop] ${JSON.stringify(last)}`,
        { cause: error },
      )
    }
    return last
  }
  /** The ring of mark `id`, as the window shows it. */
  const ring = (page: Page, id: string) =>
    page
      .locator(`[data-mark="${id}"] > .mc-pdf-ring`)
      .evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect)

  for (const [width, height] of [
    [1440, 900],
    [1920, 1080],
    [390, 844],
  ] as const)
    test(`shows the place opened whole in the window, at ${width}x${height}`, async ({
      page,
    }) => {
      // On a phone the paper opens in the Drawer, where the reader's toolbar
      // wraps to leave its frame a line tall, too short to show the place.
      test.fixme(width < 640, 'the phone Drawer leaves the reader no frame')
      await page.setViewportSize({ width, height })
      // The paper's frame starts just above the window's bottom, and the place
      // is near page 1's top, where the frame cannot scroll it any higher.
      await show(page, { ...tall, above: 'calc(100vh - 30rem)' })
      await ref(page, 'three places').click()
      await expect(mark(page, 'a1')).toBeInViewport({ ratio: 0.99 })
      expect(await page.evaluate(() => scrollX)).toBe(0)
    })

  test('scrolls the window by the least that shows the place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await show(page, { ...tall, above: 'calc(100vh - 30rem)' })
    await ref(page, 'three places').click()
    await expect(mark(page, 'a1')).toBeInViewport({ ratio: 0.99 })
    const [x, y] = await still(page)
    expect(x).toBe(0)
    expect(y).toBeGreaterThan(0)
    const { bottom } = await ring(page, 'a1')
    expect(bottom).toBeLessThanOrEqual(900)
    expect(bottom).toBeGreaterThan(899)
  })

  test('shows a place Next glides to whole in the window, once the glide ends', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await show(page, { ...tall, above: 'calc(100vh - 30rem)' })
    await ref(page, 'three places').click()
    await expect(mark(page, 'a1')).toBeInViewport({ ratio: 0.99 })
    await still(page)
    await steps(page).getByRole('button', { name: 'Next' }).click()
    await expect(position(page)).toHaveText('Place 2 of 3')
    const [x] = await still(page)
    expect(x).toBe(0)
    await expect(mark(page, 'a2')).toBeInViewport({ ratio: 0.99, timeout: 0 })
  })

  test('keeps the place clear of a top StickyBar', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await show(page, { ...tall, height: '200vh', bar: true })
    await ref(page, 'three places').click()
    await expect(mark(page, 'a1')).toBeInViewport()
    await still(page)
    // With the window scrolled past the place, near the frame's top, opening
    // it again must move the window up, and no further than the bar's scroll
    // padding allows.
    const { top } = await ring(page, 'a1')
    await page.evaluate((by) => scrollBy(0, by), top + 200)
    await ref(page, 'three places').evaluate((el: HTMLElement) =>
      el.focus({ preventScroll: true }),
    )
    await page.keyboard.press('Enter')
    await expect(mark(page, 'a1')).toBeInViewport({ ratio: 0.99 })
    await still(page)
    const bar = await page
      .locator('.mc-sticky-bar')
      .evaluate((el) => el.getBoundingClientRect().bottom)
    const shown = (await ring(page, 'a1')).top
    expect(shown).toBeGreaterThanOrEqual(bar)
    expect(shown).toBeLessThan(bar + 8)
  })

  test('leaves the window where it is while the paper is out of view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await show(page, { ...tall, above: '100vh' })
    await page.evaluate(() => scrollTo(0, 0))
    await ref(page, 'three places').evaluate((el: HTMLElement) =>
      el.focus({ preventScroll: true }),
    )
    await page.keyboard.press('Enter')
    await expect(mark(page, 'a1')).toBeAttached()
    await expect(position(page)).toHaveText('Place 1 of 3')
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
})

test.describe('a paper in a pane that scrolls inside the window', () => {
  // The paper's frame starts just above the window's bottom, below the
  // pane's, and the place is near page 1's top, where the frame cannot
  // scroll it any higher.
  const nested = {
    width: '100%',
    height: '80vh',
    aside: true,
    above: 'calc(100vh - 34rem)',
  }
  // The pane holds the mount, between a header and a footer that make the
  // window scroll too.
  test.beforeEach(({ page }) =>
    page.evaluate(() => {
      const root = document.getElementById('root')!
      const pane = document.createElement('section')
      pane.dataset.pane = ''
      pane.style.height = 'calc(100vh - 6rem)'
      pane.style.overflowY = 'auto'
      root.replaceWith(pane)
      pane.append(root)
      pane.before(
        Object.assign(document.createElement('header'), {
          textContent: 'The header',
          style: 'height: 4rem',
        }),
      )
      pane.after(
        Object.assign(document.createElement('footer'), {
          textContent: 'The footer',
          style: 'height: 10rem',
        }),
      )
    }),
  )
  /** The ring of mark `id`, as the window shows it, once it has stopped
   *  moving. */
  const rests = async (page: Page, id: string) => {
    const at = () =>
      page
        .locator(`[data-mark="${id}"] > .mc-pdf-ring`)
        .evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect)
    let last: Pick<DOMRect, 'top' | 'left'> | undefined
    let ring!: DOMRect
    let failed: unknown
    try {
      await expect
        .poll(
          async () => {
            ring = await at().then(
              (read) => ((failed = undefined), read),
              (error: unknown) => {
                failed = error
                throw error
              },
            )
            const rest = ring.top === last?.top && ring.left === last?.left
            last = ring
            return rest
          },
          { intervals: [250], timeout: 10_000 },
        )
        .toBe(true)
    } catch (error) {
      if (failed !== undefined) throw failed
      throw new Error(
        `mark ${id}'s ring kept moving; last top ${last?.top}, left ${last?.left}`,
        { cause: error },
      )
    }
    return ring
  }
  /** Grows the pane above the paper just after the paper first draws mark
   *  `id`'s ring, once the reader has had a frame to show it: by as much as
   *  puts the ring's bottom 20px below the window's, the frame still in it. */
  const growOnceDrawn = (page: Page, id: string) =>
    page.evaluate((id) => {
      const drawn = new MutationObserver(() => {
        if (!document.querySelector(`[data-mark="${id}"] > .mc-pdf-ring`))
          return
        drawn.disconnect()
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const { bottom } = document
              .querySelector(`[data-mark="${id}"] > .mc-pdf-ring`)!
              .getBoundingClientRect()
            const grown = document.createElement('div')
            grown.dataset.grown = ''
            grown.style.height = `${innerHeight - bottom + 20}px`
            document.querySelector('[data-pane]')!.prepend(grown)
          }),
        )
      })
      drawn.observe(document.body, { childList: true, subtree: true })
    }, id)

  for (const [width, height] of [
    [1440, 900],
    [1920, 1080],
  ] as const) {
    test(`shows the place opened whole in the window, at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await show(page, nested)
      await ref(page, 'three places').click()
      const { top, bottom } = await rests(page, 'a1')
      expect(top).toBeGreaterThanOrEqual(0)
      expect(bottom).toBeLessThanOrEqual(height)
      expect(await page.evaluate(() => scrollX)).toBe(0)
    })

    test(`shows the place whole while the host glides its pane to the paper, at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await show(page, nested)
      // As a host does on a press: bring the paper's side in, smoothly.
      await ref(page, 'three places').evaluate((el) =>
        el.addEventListener('click', () =>
          document
            .querySelector('main')!
            .scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
        ),
      )
      await ref(page, 'three places').click()
      const { top, bottom } = await rests(page, 'a1')
      expect(top).toBeGreaterThanOrEqual(0)
      expect(bottom).toBeLessThanOrEqual(height)
      await expect(mark(page, 'a1')).toBeInViewport({ ratio: 0.99, timeout: 0 })
    })

    test(`shows the place whole when the pane grows above it after, at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await show(page, nested)
      await growOnceDrawn(page, 'a1')
      await ref(page, 'three places').click()
      await expect(page.locator('[data-grown]')).toBeAttached()
      // The ring can sit still under the window's bottom before the reader
      // answers the grown pane, so the place is waited on before its rest.
      await expect
        .poll(() =>
          mark(page, 'a1')
            .locator('> .mc-pdf-ring')
            .evaluate((el) => el.getBoundingClientRect().bottom),
        )
        .toBeLessThanOrEqual(height)
      const { top, bottom } = await rests(page, 'a1')
      expect(top).toBeGreaterThanOrEqual(0)
      expect(bottom).toBeLessThanOrEqual(height)
      await expect(mark(page, 'a1')).toBeInViewport({ ratio: 0.99, timeout: 0 })
    })
  }

  test('moves the pane and the window to show a place above both', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await show(page, { ...nested, height: '200vh', above: '0' })
    await ref(page, 'three places').click()
    await rests(page, 'a1')
    // The window scrolls the pane's top out above it, and the pane the place
    // out above its own.
    const pane = page.locator('[data-pane]')
    const at = () =>
      pane.evaluate((el) => ({
        window: scrollY,
        pane: el.scrollTop,
        top: el.getBoundingClientRect().top,
      }))
    // The reader keeps the place shown for a moment after it is asked for,
    // until a person's wheel, touch, press or key leaves the window to them;
    // the scroll that follows is that person's, so the wheel comes first.
    await page.evaluate(() => {
      window.dispatchEvent(new WheelEvent('wheel'))
      scrollTo(0, document.body.scrollHeight)
    })
    const { top: ringTop } = await rests(page, 'a1')
    await pane.evaluate(
      (el, by) => el.scrollBy(0, by),
      ringTop - (await at()).top + 50,
    )
    const before = await at()
    expect(before.top).toBeLessThan(0)
    await ref(page, 'three places').evaluate((el: HTMLElement) =>
      el.focus({ preventScroll: true }),
    )
    await page.keyboard.press('Enter')
    const shown = await rests(page, 'a1')
    const after = await at()
    expect(shown.top).toBeGreaterThanOrEqual(0)
    expect(shown.top).toBeGreaterThanOrEqual(after.top - 0.5)
    expect(after.pane).toBeLessThan(before.pane)
    expect(after.window).toBeLessThan(before.window)
  })
})

test.describe('in Review desk', () => {
  test.use({ baseURL })
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a value opens its place in the paper, with its Excerpt and the other reader’s value under "Also cited by"', async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-1/papers/pa-1')
    await expect(screen(page, 'paper')).toBeVisible()
    await page
      .getByRole('group', { name: 'Participants', exact: true })
      .getByRole('button', { name: '1,284' })
      .click()
    await expect(page.getByRole('figure')).toContainText(
      '1,284 patients treated with capecitabine or 5-FU',
    )
    await expect(page.getByText('Also cited by')).toBeVisible()
    await expect(page.getByText(/Participants \(\w+\): 1,248/)).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })
})
