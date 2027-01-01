import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'
import { sampler } from './origins'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import type { PdfMark } from '@metacensus/library-ui/pdf'
import { landed } from './rules/motion'
import { compose, end, orders } from './ime'
import { contrast, drawn as drawnColours } from './rules/contrast.js'
import { annotation, corpus, quadsOff, sha256, targets } from './targets.js'

// Edition 2's pages: "Second edition"; "Revised: the ﬁnal count held, as the
// ledger shows."; "Its “held” ratio rose."; "See pages 3–5 for the notes on
// each, and list pages 3–5 again."; "Every high-⏎lighted word keeps its place."
const edition = {
  url: '/corpus/edition-2.pdf',
  sha256: sha256(readFileSync(join(corpus, 'edition-2.pdf'))),
}

/** A PDF of one page per entry, each line of it set in Helvetica. */
async function lettered(pages: string[][]) {
  const file = await PDFDocument.create()
  const font = await file.embedFont(StandardFonts.Helvetica)
  for (const lines of pages) {
    const page = file.addPage([300, 200])
    for (const [i, line] of lines.entries())
      page.drawText(line, { x: 20, y: 160 - i * 20, size: 12, font })
  }
  return { bytes: [...(await file.save())] }
}

type Source = { url: string; sha256: string } | { bytes: number[] }

/** Shows a PdfReader of `source` in a frame `width` by `height` px, with
 *  `marks`, and waits for its toolbar. */
async function show(
  page: Page,
  source: Source,
  { marks = [], width = 800, height = 600 } = {} as {
    marks?: PdfMark[]
    width?: number
    height?: number
  },
) {
  await page.evaluate(
    async ({ source, marks, width, height }) => {
      const { pdf, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      // A reader mounted over another keeps its toolbar until its effects run,
      // so the field waited for can be the outgoing one. Unmounting first
      // leaves only the new reader to find in.
      await mount(null)
      return mount(
        h(
          'main',
          {
            style: {
              display: 'grid',
              gridTemplateRows: 'auto minmax(0, 1fr)',
              maxWidth: `${width}px`,
              height: `${height}px`,
            },
          },
          h('h1', null, 'PdfReader'),
          h(pdf.PdfReader, {
            source:
              'bytes' in source
                ? { data: new Uint8Array(source.bytes) }
                : source,
            marks,
          }),
        ),
      )
    },
    { source, marks, width, height },
  )
  await field(page).waitFor()
}

const field = (page: Page) =>
  page.getByRole('searchbox', { name: 'Find in this paper' })
const count = (page: Page) => page.locator('.mc-pdf-find .mc-pdf-find-count')
const drawn = (page: Page) => page.locator('.mc-pdf-match')

/** Types `query` in the reader's find, waiting for its count to read `said`. */
async function find(page: Page, query: string, said: string) {
  await field(page).fill(query)
  await expect(count(page)).toHaveText(said)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test("the reader's toolbar holds the find field and a polite count beside it, and PdfPage none", async ({
  page,
}) => {
  await show(page, edition)
  await expect(field(page)).toBeVisible()
  await expect(count(page)).toHaveAttribute('aria-live', 'polite')
  await expect(count(page)).toHaveText('')
  await page.evaluate((source) => {
    const { pdf, h, mount } = window.harness
    return mount(h(pdf.PdfPage, { source, page: 2 }))
  }, edition)
  await page.locator('.mc-pdf-page canvas').waitFor()
  await expect(page.getByRole('searchbox')).toHaveCount(0)
})

for (const order of orders)
  test(`a composition in the find field searches its chosen word, not its fragments, the last input and compositionend in order ${order}`, async ({
    page,
  }) => {
    await show(page, edition)
    await field(page).focus()
    await compose(field(page), { steps: ['x', 'ｈ', 'ｈｅ'], gap: 40 })
    await page.waitForTimeout(250)
    await expect(field(page)).toHaveValue('ｈｅ')
    await expect(count(page)).toHaveText('')
    await end(field(page), 'held', order)
    await expect(count(page)).toHaveText('1 of 2')
  })

test('the find field shows its name as a placeholder that holds 4.5:1 in light and dark and fits at 375px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await show(page, edition, { width: 375 })
  await expect(field(page)).toHaveAttribute('placeholder', 'Find in this paper')
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const { ink, opacity, fill } = await field(page).evaluate((el) => {
      const placeholder = getComputedStyle(el, '::placeholder')
      return {
        ink: placeholder.color,
        opacity: placeholder.opacity,
        fill: getComputedStyle(el).backgroundColor,
      }
    })
    expect(opacity, scheme).toBe('1')
    expect(ink, scheme).not.toMatch(/rgba|\//)
    const [text, ground] = await drawnColours(field(page).locator('xpath=..'), [
      ink,
      fill,
    ])
    expect(contrast(text!, ground!), scheme).toBeGreaterThanOrEqual(4.5)
  }
  const { text, box } = await field(page).evaluate((el: HTMLInputElement) => {
    const probe = document.createElement('span')
    const style = getComputedStyle(el)
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${style.font};letter-spacing:${style.letterSpacing}`
    probe.textContent = el.placeholder
    document.body.append(probe)
    const text = probe.getBoundingClientRect().width
    probe.remove()
    const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
    return { text, box: el.clientWidth - pad }
  })
  expect(text).toBeLessThanOrEqual(box)
})

test('a query matches across case, accents, whitespace, a line break and a hyphen ending a line', async ({
  page,
}) => {
  await show(page, edition)
  for (const [query, said] of [
    ['HIGHLIGHTED', '1 of 1'],
    ['every  high lighted WORD', '1 of 1'],
    ['final', '1 of 1'],
    ['pages 3-5', '1 of 2'],
    ['"held"', '1 of 1'],
    ['nowhere in it', 'No matches'],
  ])
    await find(page, query!, said!)
  await show(page, await lettered([['Le café crème', 'est NAÏF.']]))
  await find(page, 'CAFE CREME', '1 of 1')
  await find(page, 'creme est naif', '1 of 1')
})

test('a number matches only where it stands whole', async ({ page }) => {
  await show(
    page,
    await lettered([['2347 0.37 37.5 37, 37 12,', '1,234 11,234 (37)']]),
  )
  await find(page, '37', '1 of 3')
  await find(page, '1,234', '1 of 1')
  await find(page, '3', 'No matches')
})

test('a PDF with no text says so', async ({ page }) => {
  await show(page, await lettered([[], []]))
  await find(page, 'anything', 'This PDF has no searchable text')
  await expect(drawn(page)).toHaveCount(0)
})

test('Enter and Shift+Enter step through the matches, wrapping, and the reader scrolls to the current one', async ({
  page,
}) => {
  await show(page, edition, { height: 320 })
  await find(page, 'held', '1 of 2')
  const current = page.locator('.mc-pdf-match.mc-pdf-current')
  await expect(current).toHaveCount(1)
  await expect(current).toBeInViewport()
  for (const [key, said, at] of [
    ['Enter', '2 of 2', 3],
    ['Enter', '1 of 2', 2],
    ['Shift+Enter', '2 of 2', 3],
  ] as const) {
    await field(page).press(key)
    await expect(count(page)).toHaveText(said)
    await expect(
      page
        .locator('.mc-pdf-slot')
        .nth(at - 1)
        .locator('.mc-pdf-current'),
    ).toHaveCount(1)
    await expect(current).toBeInViewport()
  }
  await find(page, 'lighted', '1 of 1')
  await expect(
    page.locator('.mc-pdf-slot').nth(4).locator(current),
  ).toHaveCount(1)
  await expect(current).toBeInViewport()
  await expect(field(page)).toBeFocused()
})

test('Enter on the sole match scrolls back to it', async ({ page }) => {
  await show(page, edition, { height: 320 })
  await find(page, 'notes', '1 of 1')
  const current = page.locator('.mc-pdf-match.mc-pdf-current')
  await expect(current).toBeInViewport()
  await page
    .getByRole('region', { name: 'Document' })
    .evaluate((box) => box.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(current).not.toBeInViewport()
  await field(page).press('Enter')
  await expect(count(page)).toHaveText('1 of 1')
  await expect(current).toBeInViewport()
})

test('stepping from 9 of 12 to 10 of 12 resizes neither the count nor the field', async ({
  page,
}) => {
  const lines = Array.from({ length: 6 }, () => 'held')
  await show(page, await lettered([lines, lines]))
  await find(page, 'held', '1 of 12')
  const widths = () =>
    Promise.all(
      [count(page), field(page)].map((it) =>
        it.evaluate((el) => el.getBoundingClientRect().width),
      ),
    )
  for (let i = 1; i < 9; i++) await field(page).press('Enter')
  await expect(count(page)).toHaveText('9 of 12')
  const nine = await widths()
  await field(page).press('Enter')
  await expect(count(page)).toHaveText('10 of 12')
  expect(await widths()).toEqual(nine)
})

test('Enter during an IME composition does not step', async ({ page }) => {
  await show(page, edition)
  await find(page, 'held', '1 of 2')
  const stepped = await field(page).evaluate((input) => {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    })
    input.dispatchEvent(event)
    return event.defaultPrevented
  })
  expect(stepped).toBe(false)
  await expect(count(page)).toHaveText('1 of 2')
})

test("every match is drawn apart from the app's marks, which stay as they were, and Escape clears the field and the matches", async ({
  page,
}) => {
  const mark: PdfMark = {
    id: 'whole',
    label: 'The whole of page 1',
    anchor: annotation(edition.sha256, {
      type: 'PdfQuadSelector' as const,
      quads: [{ page: 1, points: [20, 20, 380, 20, 380, 280, 20, 280] }],
    }),
  }
  await show(page, edition, { marks: [mark] })
  const marked = page.locator('[data-mark="whole"]')
  await expect(marked).toHaveCount(1)
  const before = await marked.evaluate((g) => g.outerHTML)
  await find(page, 'pages 3-5', '1 of 2')
  await expect(drawn(page)).toHaveCount(2)
  await expect(page.locator('.mc-pdf-current')).toHaveCount(1)
  await expect(page.locator('.mc-pdf-matches')).toHaveAttribute(
    'aria-hidden',
    'true',
  )
  expect(await marked.evaluate((g) => g.outerHTML)).toBe(before)
  await field(page).press('Escape')
  await expect(field(page)).toHaveValue('')
  await expect(drawn(page)).toHaveCount(0)
  await expect(count(page)).toHaveText('')
  expect(await marked.evaluate((g) => g.outerHTML)).toBe(before)
})

test('Ctrl or Cmd+F focuses the field from anywhere in the reader, its query selected', async ({
  page,
}) => {
  await show(page, edition)
  await find(page, 'held', '1 of 2')
  for (const from of [
    page.getByRole('region', { name: 'Document' }),
    page.getByRole('button', { name: 'Fit width' }),
  ]) {
    await from.focus()
    await page.keyboard.press('ControlOrMeta+f')
    await expect(field(page)).toBeFocused()
    expect(
      await field(page).evaluate(
        (input: HTMLInputElement) =>
          input.selectionEnd! - input.selectionStart!,
      ),
    ).toBe(4)
  }
})

test('a new query replaces the one in progress', async ({ page }) => {
  await show(page, edition)
  await field(page).pressSequentially('held')
  await field(page).fill('notes')
  await expect(count(page)).toHaveText('1 of 1')
  await expect(drawn(page)).toHaveCount(1)
})

test('findInPdf reads the document the reader holds, opening it once, and yields each page that matches', async ({
  page,
}) => {
  const opened: string[] = []
  page.on('request', (request) => {
    if (
      request.url().endsWith('/corpus/edition-2.pdf') &&
      request.headers().range?.startsWith('bytes=0-')
    )
      opened.push(request.url())
  })
  await show(page, edition)
  await page.locator('.mc-pdf-slot canvas').first().waitFor()
  expect(opened).toHaveLength(1)
  const found = await page.evaluate(async (source) => {
    const pages = []
    for await (const { page, matches } of window.harness.pdf.findInPdf(
      source,
      'PAGES 3–5',
    ))
      pages.push({ page, matches })
    return pages
  }, edition)
  expect(opened).toHaveLength(1)
  expect(found.map(({ page }) => page)).toEqual([4])
  const [first, second] = found[0]!.matches
  expect(first!.target.source.sha256).toBe(edition.sha256)
  const [quads, quote] = first!.target.selector as [
    { type: string; quads: { page: number }[] },
    { type: string; exact: string },
  ]
  expect(quads.type).toBe('PdfQuadSelector')
  expect(new Set(quads.quads.map(({ page }) => page))).toEqual(new Set([4]))
  expect(quote).toMatchObject({ type: 'TextQuoteSelector', exact: 'pages 3–5' })
  expect(second!.target.selector[1]).toMatchObject({ exact: 'pages 3–5' })
})

test('an aborted findInPdf yields nothing more', async ({ page }) => {
  await page.evaluate(() =>
    window.harness.pdf.configurePdf({ assets: '/pdf-assets/' }),
  )
  const pages = await page.evaluate(async (source) => {
    const run = async (abort: boolean) => {
      const aborted = new AbortController()
      const seen = []
      for await (const { page } of window.harness.pdf.findInPdf(source, 'the', {
        signal: aborted.signal,
      })) {
        seen.push(page)
        if (abort) aborted.abort()
      }
      return seen
    }
    return { whole: await run(false), aborted: await run(true) }
  }, edition)
  expect(pages).toEqual({ whole: [2, 4], aborted: [2] })
})

const turned = {
  url: '/corpus/rotate.pdf',
  sha256: sha256(readFileSync(join(corpus, 'rotate.pdf'))),
}

test("pdfPageGeometry reads each page's box from the document the reader holds, opening it once, and undefined past the end", async ({
  page,
}) => {
  const opened: string[] = []
  page.on('request', (request) => {
    if (
      request.url().endsWith(turned.url) &&
      request.headers().range?.startsWith('bytes=0-')
    )
      opened.push(request.url())
  })
  await show(page, turned)
  await page.locator('.mc-pdf-slot canvas').first().waitFor()
  expect(opened).toHaveLength(1)
  const pages = (
    await PDFDocument.load(readFileSync(join(corpus, 'rotate.pdf')))
  ).getPages()
  const read = await page.evaluate(
    ({ source, count }) =>
      Promise.all(
        Array.from({ length: count + 1 }, (_, i) =>
          window.harness.pdf.pdfPageGeometry(source, i + 1),
        ),
      ),
    { source: turned, count: pages.length },
  )
  expect(opened).toHaveLength(1)
  expect(read).toEqual([
    ...pages.map((p) => {
      const { x, y, width, height } = p.getCropBox()
      return {
        view: [x, y, x + width, y + height],
        rotate: p.getRotation().angle,
      }
    }),
    undefined,
  ])
})

test("a fraction of a turned page, converted through pdfPageGeometry, lands on that page's glyphs", async ({
  page,
}) => {
  await page.evaluate(() =>
    window.harness.pdf.configurePdf({ assets: '/pdf-assets/' }),
  )
  const truths = (await targets()).filter(({ url }) => url === turned.url)
  expect(truths.map(({ text }) => text)).toEqual([
    'turned0',
    'turned90',
    'turned180',
    'turned270',
  ])
  for (const t of truths) {
    const { left, top, right, bottom } = t.screen
    const rect = {
      x: left / t.width,
      y: top / t.height,
      w: (right - left) / t.width,
      h: (bottom - top) / t.height,
    }
    const quads = await page.evaluate(
      async ({ source, n, rect }) => {
        const { pdf } = window.harness
        const geometry = await pdf.pdfPageGeometry(source, n)
        return pdf
          .quadsFromFractions([rect], geometry!)
          .map((points) => ({ page: n, points }))
      },
      { source: turned, n: t.page, rect },
    )
    expect(
      quadsOff(quads, [{ page: t.page, points: t.points }]),
      t.text,
    ).toBeLessThanOrEqual(0.5)
  }
})

test('at 375px the reader with its find does not scroll sideways, and axe finds nothing in light or dark', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await show(page, edition, { width: 375 })
  await find(page, 'held', '1 of 2')
  // The search's clear button grows in, so axe reads it once it has.
  await landed(page)
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
  if (runsAxe(page))
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
})

test("/pdf-reader's reader finds in the paper it shows, findInPdf runs from code, a passage in page fractions is marked, and axe finds nothing in light or dark", async ({
  page,
}) => {
  await page.goto(`${sampler}/pdf-reader/`)
  const reader = page.locator('#reader')
  await reader.scrollIntoViewIfNeeded()
  await reader
    .getByRole('searchbox', { name: 'Find in this paper' })
    .fill('Kasba Trot')
  await expect(reader.locator('.mc-pdf-find .mc-pdf-find-count')).toHaveText(
    '1 of 1',
  )
  // One match over a line break, drawn as one shape.
  await expect(reader.locator('.mc-pdf-match')).toHaveCount(1)

  const example = page.locator('#find')
  await example.getByRole('button', { name: 'Find' }).click()
  await expect(
    example.locator('[aria-live]:not(.mc-visually-hidden)'),
  ).toHaveText('1 match')
  await expect(example.getByRole('listitem')).toHaveText([
    /^Page 1: ….*\[kasba\strot\].*…$/s,
  ])

  const fractions = page.locator('#fractions')
  await fractions.scrollIntoViewIfNeeded()
  await fractions.getByRole('button', { name: 'Mark these fractions' }).click()
  await expect(fractions.getByText(/^Page 3: view/)).toHaveText(
    'Page 3: view [0, 0, 612, 792], rotate 90',
  )
  await expect(fractions.locator('.mc-pdf-mark')).toHaveCount(1)
  if (runsAxe(page))
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await landed(page)
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, colorScheme).toEqual([])
    }
})
