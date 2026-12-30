import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { settled } from './rules/preview'

const person = (family: string, given: string) => ({
  family,
  given,
  literal: '',
})
const first = {
  id: 'first',
  published: { year: '2023', month: 'Mar', day: '4' },
  authors: [
    person('Smith', 'Jane A'),
    person('Chen', 'Wei'),
    person('Okafor', 'N'),
    person('Garcia', 'Luis'),
    person('Kim', 'Soo'),
  ],
  title: 'Sleep duration and next-day recall in adults: a cohort study',
  journal: 'J Sleep Res',
  identifiers: [
    { scheme: 'DOI', value: '10.1000/xyz123' },
    { scheme: 'Pmid', value: '12345678' },
    { scheme: 'Unspecified', value: 'internal-7' },
  ],
}
const second = {
  id: 'second',
  published: { year: '2023', month: 'Nov' },
  authors: [person('Smith', 'Rae')],
}
const group = {
  id: 'group',
  published: { year: '2019', season: 'Spring' },
  authors: [{ family: '', given: '', literal: 'Sleep Study Group' }],
  journal: 'Sleep Health',
}

/** Mounts a PaperRef to `shown`, named among all three papers, between two
 *  links. */
const mount = (page: Page, shown: 'first' | 'group' = 'first') =>
  page.evaluate(
    ({ papers, shown }) => {
      const { ui, h, mount } = window.harness
      const paper = papers.find(({ id }) => id === shown)!
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'PaperRef'),
          h('a', { href: '#before' }, 'Before'),
          h(
            'p',
            null,
            'Recall rose with sleep ',
            h(ui.PaperNames, {
              papers,
              children: h(ui.PaperRef, { paper, href: `#${paper.id}` }),
            }),
            '.',
          ),
          h('a', { href: '#after' }, 'After'),
        ),
      )
    },
    { papers: [first, second, group], shown },
  )

const link = (page: Page) => page.locator('.mc-paper-ref a')
const preview = (page: Page) => page.locator('.mc-entity-ref-preview')
const hover = async (page: Page) => {
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await link(page).hover()
  await expect(preview(page)).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('a hover previews the kind, the name, the title, three authors, the journal and date, and the identifiers, in order', async ({
  page,
}) => {
  await mount(page)
  await expect(link(page)).toHaveAccessibleName('Paper: 2023a Smith')
  await hover(page)
  await expect(preview(page).locator('p')).toHaveText([
    'Paper',
    '2023a Smith',
    first.title,
    'Smith JA, Chen W, Okafor N and 2 more',
    'J Sleep Res · 2023 Mar 4',
    'DOI 10.1000/xyz123 · PMID 12345678 · internal-7',
  ])
})

test('a fact with nothing to say is left out, and a group reads in full', async ({
  page,
}) => {
  await mount(page, 'group')
  await expect(link(page)).toHaveAccessibleName('Paper: 2019 Sleep Study Group')
  await hover(page)
  await expect(preview(page).locator('p')).toHaveText([
    'Paper',
    '2019 Sleep Study Group',
    'Sleep Study Group',
    'Sleep Health · 2019 Spring',
  ])
})

test('keyboard focus opens it, Escape closes it keeping focus, and Enter follows the link', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  // WebKit tabs to links only with Alt.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(link(page)).toBeFocused()
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview(page)).toBeHidden()
  await expect(link(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#first$/)
})

test(
  'axe passes with the preview open, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    await hover(page)
    await settled(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      // The preview is a dialog with no name, so that its text describes the
      // link.
      const { violations } = await new AxeBuilder({ page })
        .disableRules(['aria-dialog-name'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
  },
)

test('at 375px, with the preview open, the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page)
  await hover(page)
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
})

test.describe('under touch emulation', () => {
  test.use({ hasTouch: true })

  test('a long press opens the preview, and a tap follows the link', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', 'Firefox emulates no touch screen')
    await mount(page)
    // Playwright has no long press: a touch pointer held past React Aria's
    // 500 ms threshold.
    await link(page).evaluate(async (a) => {
      const { x, y } = a.getBoundingClientRect()
      const touch = (type: string) =>
        a.dispatchEvent(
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
    })
    await expect(preview(page)).toBeVisible()
    await expect(page).not.toHaveURL(/#first$/)
    await page.keyboard.press('Escape')
    await expect(preview(page)).toBeHidden()
    // The synthetic long press leaves React Aria's prevent-click listener in
    // place for 100 ms after its pointerup.
    await page.waitForTimeout(200)
    await link(page).tap()
    await expect(page).toHaveURL(/#first$/)
  })
})
