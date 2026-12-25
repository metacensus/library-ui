import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Evidence, Place } from '@metacensus/library-ui'
import type { PdfAnchor } from '@metacensus/library-ui/pdf/anchor'
import { expectFloats } from './rules/floats'
import { expectSaidInWords } from './rules/words'

import { expectSurface, settled } from './rules/preview'

const sha = 'e'.repeat(64)
const anchored = (id: string, exact: string): Place => {
  const anchor: PdfAnchor = {
    '@context': 'http://www.w3.org/ns/anno.jsonld',
    type: 'Annotation',
    target: {
      source: { sha256: sha },
      selector: [
        {
          type: 'PdfQuadSelector',
          quads: [{ page: 1, points: [0, 0, 1, 0, 1, 1, 0, 1] }],
        },
        {
          type: 'TextQuoteSelector',
          exact,
          prefix: 'before ',
          suffix: ' after',
        },
      ],
    },
  }
  return { id, source: sha, anchor }
}

const evidence: Evidence = {
  sources: [{ sha256: sha, title: 'A paper', cite: '2026 Example' }],
  places: [
    anchored('a', 'the first words'),
    anchored('b', 'the second words'),
    anchored('c', 'the third words'),
    { id: 'page', source: sha, page: 2, quote: 'median follow-up' },
    { id: 'gone', source: sha, quote: 'deaths' },
  ],
  subjects: ['three', 'one', 'page', 'gone'].map((id) => ({ id, text: id })),
  links: [
    ...['a', 'b', 'c'].map((place) => ({ subject: 'three', place })),
    { subject: 'one', place: 'a' },
    { subject: 'page', place: 'page' },
    { subject: 'gone', place: 'gone' },
  ],
}

/** Mounts a ref in a sentence between two links, `props` over its subject, in
 *  a Dialog or a Drawer when `within` says. */
const mount = (
  page: Page,
  props: object = {},
  width = '40rem',
  within?: 'dialog' | 'drawer',
) =>
  page.evaluate(
    ({ evidence, props, width, within }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const sentence = h(
        'p',
        null,
        'The rate is ',
        h(ui.SourceRef, {
          evidence,
          subject: 'three',
          onOpen: (subject: string) => window.calls.push([subject]),
          children: 'three times higher',
          ...props,
        }),
        ' in carriers.',
      )
      return mount(
        h(
          'main',
          { style: { width } },
          h('h1', null, 'SourceRef'),
          h('a', { href: '#before' }, 'Before'),
          within
            ? h(
                ui.Dialog,
                {
                  side: within === 'dialog' ? undefined : 'end',
                  open: true,
                  title: 'Layer',
                  onClose: () => window.calls.push(['close']),
                } as never,
                sentence,
              )
            : sentence,
          h('a', { href: '#after' }, 'After'),
        ),
      )
    },
    { evidence, props, width, within },
  )

const ref = (page: Page) => page.locator('.mc-source-ref')
const preview = (page: Page) => page.locator('.mc-source-ref-preview')
/** Hovers the ref, once the pointer has moved on the page, as React Aria counts. */
const hover = async (page: Page) => {
  await page.mouse.move(1, 1)
  await ref(page).hover()
}
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

for (const [subject, summary, style] of [
  ['three', '3 places', 'solid'],
  ['one', '1 place', 'solid'],
  ['page', 'page 2 only, no exact place', 'dashed'],
  ['gone', 'not found in the paper', 'dotted'],
] as const)
  test(`${subject}: it is named by its words, described by "${summary}" before any hover, and underlined ${style}`, async ({
    page,
  }) => {
    await mount(page, { subject })
    await expect(ref(page)).toHaveAccessibleName('three times higher')
    await expect(ref(page)).toHaveAccessibleDescription(summary)
    await expectSaidInWords(ref(page), summary)
    expect(await ref(page).ariaSnapshot()).not.toMatch(/\p{S}/u)
    await expect(ref(page)).toHaveCSS('text-decoration-style', style)
    await expect(preview(page)).toHaveCount(0)
  })

test('the note look draws its children as a bracketed superscript and is named by its label', async ({
  page,
}) => {
  await mount(page, { look: 'note', label: 'Note 1', children: '1' })
  await expect(ref(page)).toHaveAccessibleName('Note 1')
  await expect(ref(page).locator('sup')).toHaveText('[1]')
  await expect(ref(page)).toHaveText('[1]')
  await expectSaidInWords(ref(page), ['Note 1', '3 places'])
  const { size, height } = await ref(page).evaluate((el) => ({
    size: parseFloat(getComputedStyle(el.querySelector('sup')!).fontSize),
    height: el.parentElement!.getBoundingClientRect().height,
  }))
  expect(size).toBeLessThan(
    await ref(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  )
  expect(height).toBeLessThan(40)
})

test('a hover shows the summary, two Excerpts and "and 1 more", and the description holds them while it is open', async ({
  page,
}) => {
  await mount(page)
  await page.mouse.move(1, 1)
  await ref(page).hover()
  await expect(preview(page)).toBeVisible()
  await expect(preview(page)).toHaveRole('dialog')
  await expect(preview(page).locator('.mc-source-ref-summary')).toHaveText(
    '3 places',
  )
  await expect(preview(page).locator('figure.mc-excerpt')).toHaveCount(2)
  await expect(preview(page).locator('.mc-source-ref-more')).toHaveText(
    'and 1 more',
  )
  await expect(preview(page).locator('figcaption').first()).toContainText(
    '2026 Example',
  )
  await expect(ref(page)).toHaveAccessibleDescription(/3 places.*3 places/)
  await page.mouse.move(1, 1)
  await expect(preview(page)).toBeHidden()
  await expect(ref(page)).toHaveAccessibleDescription('3 places')
})

test('keyboard focus shows it, Escape closes it keeping focus, and Enter and Space each call onOpen once', async ({
  page,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  await expect(ref(page)).toBeFocused()
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview(page)).toBeHidden()
  await expect(ref(page)).toBeFocused()
  expect(await calls(page)).toEqual([])
  await page.keyboard.press('Enter')
  expect(await calls(page)).toEqual([['three']])
  await page.keyboard.press('Space')
  expect(await calls(page)).toEqual([['three'], ['three']])
})

test('a click calls onOpen once, with the subject', async ({ page }) => {
  await mount(page)
  await ref(page).click()
  expect(await calls(page)).toEqual([['three']])
})

test('a click with no pointer, as a screen reader sends, calls onOpen', async ({
  page,
}) => {
  await mount(page)
  await ref(page).evaluate((button) =>
    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }),
    ),
  )
  expect(await calls(page)).toEqual([['three']])
})

test('given an href it is a link and follows it', async ({ page }) => {
  await mount(page, { href: '#there' })
  await expect(
    page.getByRole('link', { name: 'three times higher' }),
  ).toHaveCount(1)
  await ref(page).click()
  await expect(page).toHaveURL(/#there$/)
  expect(await calls(page)).toEqual([])
})

test('with nowhere to open, activating it shows the preview', async ({
  page,
}) => {
  await mount(page, { onOpen: undefined })
  await ref(page).click()
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview(page)).toBeHidden()
})

test('a subject with no place is plain text', async ({ page }) => {
  await mount(page, { subject: 'nothing' })
  await expect(ref(page)).toHaveCount(0)
  await expect(page.locator('p')).toHaveText(
    'The rate is three times higher in carriers.',
  )
})

test('a note whose subject has no place keeps its bracketed superscript, and is no button', async ({
  page,
}) => {
  await mount(page, {
    subject: 'nothing',
    look: 'note',
    label: 'Note 1',
    children: '1',
  })
  await expect(ref(page)).toHaveCount(0)
  await expect(page.locator('sup')).toHaveText('[1]')
})

test('the preview of a page-only place and of a missing one show the words sought', async ({
  page,
}) => {
  await mount(page, { subject: 'page' })
  await hover(page)
  await expect(preview(page)).toContainText(
    'Only page 2 was found, not the words median follow-up',
  )
  await expect(preview(page).locator('q.mc-excerpt-sought')).toHaveText(
    'median follow-up',
  )
  await expect(preview(page).locator('.mc-source-ref-more')).toHaveCount(0)
  await mount(page, { subject: 'gone' })
  await hover(page)
  await expect(preview(page)).toContainText(
    'Nothing in this paper matches deaths',
  )
})

test('its words, summary and Excerpts take the app’s words', async ({
  page,
}) => {
  await mount(page, {
    summaryManyLabel: '{count} lugares',
    moreLabel: 'y {count} más',
    badgeExactLabel: 'Exacto',
  })
  await expect(ref(page)).toHaveAccessibleDescription('3 lugares')
  await hover(page)
  await expect(preview(page)).toContainText('y 1 más')
  await expect(preview(page).locator('.mc-status-chip').first()).toHaveText(
    'Exacto',
  )
})

for (const scheme of ['light', 'dark'] as const)
  test(`its preview floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await hover(page)
    await expectFloats(preview(page), scheme)
  })

test('at 375px the page does not scroll sideways, the preview open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, {}, 'auto')
  await hover(page)
  await expect(preview(page)).toBeVisible()
  const { scroll, client, box } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
    box: document
      .querySelector('.mc-source-ref-preview')!
      .getBoundingClientRect().width,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
  expect(box).toBeLessThanOrEqual(375 - 32)
})

for (const scheme of ['light', 'dark'] as const)
  test(
    `axe finds nothing in ${scheme}, the preview shut or open`,
    { tag: '@chromium-only' },
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme })
      await mount(page)
      const axe = async () =>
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
              // The preview is a dialog with no name: its text describes the ref.
              .disableRules(['aria-dialog-name'])
              .analyze()
          ).violations,
        ).toEqual([])
      await axe()
      await hover(page)
      await expect(preview(page)).toBeVisible()
      await settled(page)
      await axe()
    },
  )

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`with ${reducedMotion} motion`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion }))

    test('its preview is on the Popover surface, at least 320px wide, and opens on hover and on focus', async ({
      page,
      browserName,
    }) => {
      await mount(page)
      await hover(page)
      await expectSurface(preview(page), reducedMotion === 'no-preference')
      await page.mouse.move(1, 1)
      await expect(preview(page)).toBeHidden()
      await page.getByRole('link', { name: 'Before' }).focus()
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
      await expectSurface(preview(page), reducedMotion === 'no-preference')
    })

    for (const within of ['dialog', 'drawer'] as const)
      test(`Escape over a ${within} closes only the preview`, async ({
        page,
      }) => {
        await mount(page, {}, '40rem', within)
        await hover(page)
        await expect(preview(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(preview(page)).toBeHidden()
        await expect(page.getByRole('dialog', { name: 'Layer' })).toBeVisible()
        expect(await calls(page)).toEqual([])
      })

    test('opening a Popover closes the preview', async ({ page }) => {
      await page.evaluate((evidence) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h(ui.SourceRef, {
              evidence,
              subject: 'three',
              onOpen: () => {},
              children: 'three times higher',
            }),
            h(ui.Popover, { trigger: 'About', children: h('p', null, 'Hi') }),
          ),
        )
      }, evidence)
      await page.getByRole('button', { name: 'About' }).focus()
      await hover(page)
      await expect(preview(page)).toBeVisible()
      // The pointer stays on the ref, so only the stack closes the preview.
      await page.keyboard.press('Enter')
      await expect(page.locator('.mc-popover-surface')).toHaveCount(1)
      await expect(preview(page)).toBeHidden()
    })
  })

test('words that wrap across lines keep the preview at most 480px wide', async ({
  page,
}) => {
  await mount(
    page,
    {
      href: '#paper',
      children:
        'three times higher among carriers of the variant allele, and higher again in those who also carry a second risk variant, the rate rising with each',
    },
    '40rem',
  )
  const lines = await ref(page).evaluate((el) => el.getClientRects().length)
  expect(lines).toBeGreaterThan(1)
  await hover(page)
  await expectSurface(preview(page), true)
})

test.describe('under touch emulation', () => {
  test.use({ hasTouch: true })

  test('a long press shows the preview and does not call onOpen', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', 'Firefox emulates no touch screen')
    await mount(page)
    // Playwright has no long press: a touch pointer held past React Aria's
    // 500 ms threshold.
    await ref(page).evaluate(async (button) => {
      const { x, y } = button.getBoundingClientRect()
      const touch = (type: string) =>
        button.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            pointerId: 2,
            pointerType: 'touch',
            isPrimary: true,
            width: 20,
            height: 20,
            pressure: type === 'pointerdown' ? 0.5 : 0,
            buttons: type === 'pointerdown' ? 1 : 0,
            clientX: x + 4,
            clientY: y + 4,
          }),
        )
      touch('pointerdown')
      await new Promise((resolve) => setTimeout(resolve, 800))
      touch('pointerup')
      // The click a touch browser sends after the pointer lifts.
      button.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }),
      )
    })
    await expect(preview(page)).toBeVisible()
    expect(await calls(page)).toEqual([])
  })
})
