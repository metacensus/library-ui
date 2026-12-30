import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Evidence, Place } from '@metacensus/library-ui'
import { annotation, corpus, sha256 } from './targets.js'
import {
  answering,
  baseURL,
  expectAccessible,
  screen,
  settled,
} from './review-desk'
import { faded } from './rules/fade'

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
    { id: 'pager', text: 'a page only' },
    { id: 'lost', text: 'nothing found' },
    { id: 'moves', text: 'a place that moved' },
    { id: 'drops', text: 'a place that went' },
  ],
  links: [
    { subject: 'many', place: 'a1', relation: 'supports' },
    { subject: 'many', place: 'a2', relation: 'supports' },
    { subject: 'many', place: 'b1', relation: 'supports' },
    { subject: 'pager', place: 'page' },
    { subject: 'lost', place: 'gone' },
    { subject: 'moves', place: 'moved' },
    { subject: 'drops', place: 'dropped' },
  ],
}

/** Mounts a ReadingLayout over `evidence`, its report a paragraph with a note
 *  after each subject, numbered in order. */
async function show(
  page: Page,
  { width = 1000, of = evidence, props = {} } = {} as {
    width?: number
    of?: Evidence
    props?: object
  },
) {
  await page.evaluate(
    ({ evidence, width, props }) => {
      const { pdf, ui, h, mount } = window.harness
      pdf.configurePdf({ assets: '/pdf-assets/' })
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const notes = evidence.subjects.map(({ id }, i) =>
        h(
          'span',
          { key: id },
          `Claim ${i + 1}.`,
          h(ui.SourceRef, {
            evidence,
            subject: id,
            look: 'note',
            label: `Note ${i + 1}`,
            children: String(i + 1),
          }),
          ' ',
        ),
      )
      return mount(
        h(
          'main',
          { style: { width } },
          h(pdf.ReadingLayout, {
            evidence,
            children: h('p', null, ...notes),
            ...props,
          }),
        ),
      )
    },
    { evidence: of, width, props },
  )
}

const note = (page: Page, n: number) =>
  page.getByRole('button', { name: `Note ${n}` })
const dialog = (page: Page, n: number) =>
  page.getByRole('dialog', { name: `Note ${n}` })
const drawer = (page: Page) => page.getByRole('dialog', { name: 'The paper' })
const mark = (page: Page, id: string) => page.locator(`[data-mark="${id}"]`)
/** The Dialog's and the Drawer's own focus settle a task after they open. */
const settle = (page: Page) =>
  page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)))
/** Presses "Open the paper here" as a person does, once the crops in view are
 *  drawn. A crop draws as it nears the view and resizes its figure, moving the
 *  buttons below it, and a press that starts on one button and ends on another
 *  clicks neither. */
async function openPaper(page: Page, n: number, place = 0) {
  const button = dialog(page, n)
    .getByRole('button', { name: 'Open the paper here' })
    .nth(place)
  await expect(async () => {
    await button.scrollIntoViewIfNeeded()
    expect(
      await dialog(page, n).evaluate((el) => {
        const body = el.querySelector('.mc-dialog-body')!
        const { top, bottom } = body.getBoundingClientRect()
        return [
          ...body.querySelectorAll('.mc-pdf-page[aria-busy="true"]'),
        ].filter((crop) => {
          const box = crop.getBoundingClientRect()
          return box.bottom > top && box.top < bottom
        }).length
      }),
    ).toBe(0)
  }).toPass()
  await button.click()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the report renders with no paper, and nothing requests one before a note opens', async ({
  page,
}) => {
  const requested: string[] = []
  page.on('request', ({ url }) => {
    if (url().endsWith('.pdf')) requested.push(url())
  })
  await show(page)
  await expect(page.getByText('Claim 1.')).toBeVisible()
  await expect(page.locator('main > :not(dialog)')).toHaveCount(1)
  await expect(page.locator('.mc-pdf-reader, .mc-pdf-page')).toHaveCount(0)
  await settle(page)
  expect(requested).toEqual([])
})

test('a click and Enter each open a Dialog named by the note, saying the subject, its summary and its places in link order', async ({
  page,
}) => {
  await show(page)
  for (const activate of ['click', 'enter'] as const) {
    if (activate === 'click') await note(page, 1).click()
    else {
      await note(page, 1).focus()
      await page.keyboard.press('Enter')
    }
    await expect(dialog(page, 1)).toBeVisible()
    await expect(dialog(page, 1)).toContainText('Many: three places')
    await expect(dialog(page, 1)).toContainText('3 places')
    await expect(dialog(page, 1).locator('li q')).toHaveText([
      one.targets[0]!.text,
      one.targets[1]!.text,
      hyphens.targets[0]!.text,
    ])
    await page.keyboard.press('Escape')
    await expect(dialog(page, 1)).toBeHidden()
  }
})

test('a place shows its passage cropped, its whole page where only the page is known, and nothing where nothing was found', async ({
  page,
}) => {
  await show(page)
  await note(page, 1).click()
  // The page's marks are images too, and draw after it.
  const cropped = dialog(page, 1)
    .locator('li')
    .first()
    .getByRole('img', { name: /^Page/ })
  await expect(cropped).toHaveAccessibleName('Page 1')
  await expect(dialog(page, 1).getByRole('img', { name: /^Page/ })).toHaveCount(
    3,
  )
  await expect(mark(page, 'a1')).toBeVisible()
  await page.keyboard.press('Escape')

  await note(page, 2).click()
  await expect(dialog(page, 2)).toContainText('Only page 3 was found')
  await expect(
    dialog(page, 2).getByRole('group', { name: 'Page 3' }),
  ).toBeVisible()
  await expect(dialog(page, 2).getByRole('img', { name: /^Page/ })).toHaveCount(
    0,
  )
  await page.keyboard.press('Escape')

  await note(page, 3).click()
  await expect(dialog(page, 3)).toContainText('Nothing in this paper matches')
  await expect(dialog(page, 3).locator('.mc-pdf-page')).toHaveCount(0)
})

test('a place edition 2 moves lowers to approximate, and one it lacks to its page, whole', async ({
  page,
}) => {
  await show(page, {
    of: {
      ...evidence,
      sources: [
        evidence.sources[2]!,
        evidence.sources[0]!,
        evidence.sources[1]!,
      ],
    },
  })
  await note(page, 4).click()
  await expect(dialog(page, 4).locator('.mc-status-chip')).toHaveText(
    'Approximate',
  )
  await expect(dialog(page, 4).getByRole('img', { name: /^Page/ })).toHaveCount(
    1,
  )
  await page.keyboard.press('Escape')
  await note(page, 5).click()
  await expect(dialog(page, 5).locator('.mc-status-chip')).toHaveText(
    'Page 2 only',
  )
  await expect(dialog(page, 5).getByRole('img', { name: /^Page/ })).toHaveCount(
    0,
  )
  await expect(
    dialog(page, 5).getByRole('group', { name: 'Page 2' }),
  ).toBeVisible()
})

test('"Open the paper here" closes the Dialog and opens the paper marked at that place, and closing it, by its button or Escape, returns focus to the note', async ({
  page,
}) => {
  await show(page)
  for (const close of ['button', 'escape'] as const)
    for (const activate of ['click', 'enter'] as const) {
      if (activate === 'click') await note(page, 1).click()
      else {
        await note(page, 1).focus()
        await page.keyboard.press('Enter')
      }
      await openPaper(page, 1, 1)
      await expect(drawer(page)).toBeVisible()
      await expect(dialog(page, 1)).toBeHidden()
      await expect(drawer(page)).toContainText('Edition one')
      await expect(drawer(page).locator('.mc-pdf-mark')).toHaveCount(1)
      await expect(mark(page, 'a2')).toHaveAttribute('aria-current', 'true')
      await expect(mark(page, 'a2')).toHaveAccessibleName('Many: three places')
      await expect(mark(page, 'a2')).toBeInViewport()
      // The native dialog's close event comes a task late, and its focus return
      // must not take focus out of the Drawer.
      await settle(page)
      expect(
        await drawer(page).evaluate((el) =>
          el.contains(document.activeElement),
        ),
      ).toBe(true)
      if (close === 'button')
        await drawer(page).getByRole('button', { name: 'Close' }).click()
      else await page.keyboard.press('Escape')
      await expect(drawer(page)).toBeHidden()
      await expect(note(page, 1)).toBeFocused()
      await settle(page)
      await expect(note(page, 1)).toBeFocused()
    }
})

test('closing the Dialog by Escape returns focus to the note', async ({
  page,
}) => {
  await show(page)
  await note(page, 2).click()
  await expect(dialog(page, 2)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog(page, 2)).toBeHidden()
  await settle(page)
  await expect(note(page, 2)).toBeFocused()
})

test('the note is focus mode: a short note and a long one open at one width, over a blurred scrim', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1200 })
  await show(page, { width: 1400 })
  const widths: number[] = []
  for (const n of [3, 1]) {
    await note(page, n).click()
    await expect(dialog(page, n)).toBeVisible()
    widths.push((await dialog(page, n).boundingBox())!.width)
    expect(
      await dialog(page, n).evaluate(
        (el) => getComputedStyle(el, '::backdrop').backdropFilter,
      ),
    ).toBe('blur(6px)')
    await page.keyboard.press('Escape')
    await expect(dialog(page, n)).toBeHidden()
  }
  expect(widths[0]).toBe(widths[1])
})

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`with ${reducedMotion} motion`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion }))

    test('Escape closes the note and returns focus to it; the paper opens beside the page and Escape closes only it', async ({
      page,
    }) => {
      await show(page)
      await note(page, 1).click()
      await expect(dialog(page, 1)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog(page, 1)).toBeHidden()
      await expect(note(page, 1)).toBeFocused()

      await note(page, 1).click()
      await openPaper(page, 1)
      await expect(drawer(page)).toBeVisible()
      await expect(dialog(page, 1)).toBeHidden()
      await settle(page)
      // The Drawer is not modal: a second note opens above it, and Escape
      // closes the topmost layer only.
      await note(page, 2).click()
      await expect(dialog(page, 2)).toBeVisible()
      await expect(drawer(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(dialog(page, 2)).toBeHidden()
      await expect(drawer(page)).toBeVisible()
      await settle(page)
      await expect(note(page, 2)).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(drawer(page)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(drawer(page)).toBeHidden()
      // Focus was on note 2, so closing the Drawer leaves it there.
      await expect(note(page, 2)).toBeFocused()
    })
  })

test('a place not found opens the paper at its start, with nothing marked', async ({
  page,
}) => {
  await show(page)
  await note(page, 3).click()
  await openPaper(page, 3)
  await expect(drawer(page)).toBeVisible()
  await expect(drawer(page).locator('.mc-pdf-slot').first()).toBeInViewport()
  await expect(drawer(page).locator('.mc-pdf-mark')).toHaveCount(0)
})

test('its words, and Excerpt’s, are the app’s', async ({ page }) => {
  await show(page, {
    props: {
      openPaperLabel: 'Abrir el papel',
      paperLabel: 'El papel',
      closeLabel: 'Cerrar',
      badgeExactLabel: 'Exacto',
    },
  })
  await note(page, 1).click()
  await expect(dialog(page, 1).locator('.mc-status-chip').first()).toHaveText(
    'Exacto',
  )
  await dialog(page, 1)
    .getByRole('button', { name: 'Abrir el papel' })
    .first()
    .click()
  const el = page.getByRole('dialog', { name: 'El papel' })
  await expect(el.getByRole('button', { name: 'Cerrar' })).toBeVisible()
})

test('a source with no pdf shows each place in words, with no crop and no button', async ({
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
  await note(page, 1).click()
  await expect(dialog(page, 1).locator('figure')).toHaveCount(3)
  await expect(dialog(page, 1).locator('.mc-pdf-page')).toHaveCount(0)
  await expect(
    dialog(page, 1).getByRole('button', { name: 'Open the paper here' }),
  ).toHaveCount(0)
})

test.describe('at 375px', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('the page does not scroll sideways, the Dialog or the Drawer open', async ({
    page,
  }) => {
    await show(page, { width: 343 })
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
    expect(await sideways()).toBe(false)
    await note(page, 1).click()
    await expect(dialog(page, 1)).toBeVisible()
    await expect(mark(page, 'a1')).toBeVisible()
    expect(await sideways()).toBe(false)
    await openPaper(page, 1)
    await expect(drawer(page)).toBeVisible()
    await expect(mark(page, 'a1')).toBeInViewport()
    expect(await sideways()).toBe(false)
  })
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, with the Dialog and with the Drawer open`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      const axe = async () => {
        // Axe reads colours through opacity: let every finite animation end.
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
        ).toEqual([])
      }
      await show(page)
      await axe()
      await note(page, 1).click()
      await expect(mark(page, 'a1')).toBeVisible()
      await axe()
      await openPaper(page, 1)
      await expect(mark(page, 'a1')).toBeInViewport()
      await axe()
    },
  )

test.describe('in Review desk', () => {
  test.use({ baseURL })
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a numbered note opens its claim and a way into the paper', async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-1/report')
    await expect(screen(page, 'report')).toBeVisible()
    await page.getByRole('button', { name: 'Note 1', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Note 1' })
    await expect(dialog).toContainText(
      /2026 Example enrolled 1,284 or 1,248 participants/,
    )
    await expect(
      dialog.getByRole('button', { name: 'Open the paper here' }).first(),
    ).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })
})
