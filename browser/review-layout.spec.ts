import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Evidence, Place } from '@metacensus/library-ui'
import { annotation, corpus, sha256 } from './targets.js'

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
    source(one, 'Edition one', 'One 2026'),
    source(hyphens, 'Hyphens', 'Hyphens 2026'),
    source(two, 'Edition two', 'Two 2026'),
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
  } = {} as {
    width?: number
    height?: number
    of?: Evidence
    props?: object
    /** Renders into the mount before, keeping its state. */
    again?: boolean
    /** Adds a field to the work, for what a reader types there. */
    typed?: boolean
  },
) {
  await page.evaluate(
    ({ evidence, width, height, props, key, typed }) => {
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
      return mount(
        h(
          'main',
          { key, style: { width, height } },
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
      typed,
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
  await expect(excerpt).toContainText('One 2026')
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
  // Nothing declared was told in between.
  expect(await told('moved')).toHaveLength(1)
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
  test(`axe finds nothing in ${scheme}, with a subject open and with the Drawer open`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    const axe = async (within?: Locator) =>
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .disableRules(['aria-dialog-name'])
            .analyze()
        ).violations,
        String(within),
      ).toEqual([])
    await show(page)
    await axe()
    await ref(page, 'three places').click()
    await expect(mark(page, 'a1')).toBeInViewport()
    await axe()
    await page.setViewportSize({ width: 375, height: 812 })
    await show(page, { width: 343, height: 600 })
    await ref(page, 'three places').click()
    await expect(page.getByRole('dialog', { name: 'The paper' })).toBeVisible()
    await expect(mark(page, 'a1')).toBeInViewport()
    await axe()
  })

test.describe('in Survey desk', () => {
  test.use({
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
  })

  const refs = (page: Page) =>
    page.locator('.mc-tab-panel').first().locator('.mc-source-ref')
  const summary = (page: Page) => page.getByRole('tab', { name: 'Summary' })
  const questionnaire = (page: Page) =>
    page.getByRole('tab', { name: 'Questionnaire' })

  test.beforeEach(async ({ page }) => {
    await page.goto('/apps/survey-desk/#/surveys/s-1')
    // Country, Year, Responses and Weighted to, in the order the Summary lists them.
    await expect(refs(page)).toHaveCount(4)
  })

  test('Country, Year and Responses are found in the paper, and Weighted to is not', async ({
    page,
  }) => {
    const states = await refs(page).evaluateAll((all) =>
      all.map((el) => el.getAttribute('data-state')),
    )
    expect(states).toEqual(['located', 'located', 'located', 'missing'])
  })

  test('Country and Year share the cover, so each lists the other under "Also cited by"', async ({
    page,
  }) => {
    const also = page.getByRole('list', { name: 'Also cited by' })
    await refs(page).nth(0).click()
    await expect(position(page)).toHaveText('Place 1 of 1')
    await expect(also).toContainText('Year')
    await expect(also).not.toContainText('Country')
    await expect(page.locator('.mc-pdf-mark')).toHaveCount(1)
    await refs(page).nth(1).click()
    await expect(also).toContainText('Country')
    await expect(also).not.toContainText('Year')
  })

  test('Year steps from the cover to page 1, where it scrolls and marks no current place', async ({
    page,
  }) => {
    await refs(page).nth(1).click()
    await expect(position(page)).toHaveText('Place 1 of 2')
    await expect(page.locator('.mc-pdf-mark')).toHaveCount(1)
    await steps(page).getByRole('button', { name: 'Next' }).click()
    await expect(position(page)).toHaveText('Place 2 of 2')
    await expect(page.locator('.mc-pdf-mark[aria-current]')).toHaveCount(0)
    await expect(page.locator('.mc-pdf-slot').first()).toBeInViewport()
    await expect(strip(page).locator('.mc-status-chip')).toHaveText(
      'Page 1 only',
    )
  })

  test('Weighted to opens with no mark and nothing scrolled', async ({
    page,
  }) => {
    await refs(page).nth(3).click()
    await expect(strip(page).locator('.mc-excerpt')).toContainText(
      'Nothing in this paper matches',
    )
    await expect(page.locator('.mc-pdf-mark')).toHaveCount(0)
  })

  test('a mark in the Questionnaire lists who cites it, and a row leads back to the Summary with that fact open and the tab focused', async ({
    page,
  }) => {
    await questionnaire(page).click()
    const cover = page.locator('[data-mark="questionnaire-cover"]')
    await expect(cover).toHaveAccessibleName('Country, Year')
    // A mark's hit area sits under the text layer, which a pointer reaches through.
    const box = (await cover.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    const cited = page.getByRole('list', { name: 'Cited by' })
    await expect(cited).toContainText('Country')
    await cited.getByRole('button', { name: /Year/ }).click()
    await expect(summary(page)).toHaveAttribute('aria-selected', 'true')
    await expect(summary(page)).toBeFocused()
    await expect(strip(page).locator('.mc-review-subject')).toHaveText(/Year/)
    await expect(position(page)).toHaveText('Place 1 of 2')
  })
})
