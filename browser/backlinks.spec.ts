import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Evidence } from '@metacensus/library-ui'
import { expectProseLink } from './rules/link'

const sha = 'f'.repeat(64)

// Links list the sentence first, so link order is not subject order.
const evidence: Evidence = {
  sources: [{ sha256: sha, title: 'A paper', cite: '2026 Example' }],
  places: [
    { id: 'shared', source: sha, page: 1, quote: 'the shared words' },
    { id: 'alone', source: sha, page: 2, quote: 'the lone words' },
  ],
  subjects: [
    { id: 'size', label: 'Cohort size', text: '1,284' },
    { id: 'sentence', text: 'A claim in a sentence.' },
    { id: 'bare', text: 'No relation' },
    { id: 'other', text: 'Cites another place' },
  ],
  links: [
    { subject: 'sentence', place: 'shared', relation: 'qualifies' },
    { subject: 'size', place: 'shared', relation: 'supports' },
    { subject: 'size', place: 'shared', relation: 'locates' },
    { subject: 'size', place: 'shared', relation: 'supports' },
    { subject: 'bare', place: 'shared' },
    { subject: 'other', place: 'alone' },
  ],
}

/** Mounts Backlinks in a sentence-sized column, `props` over `place`. */
const mount = (page: Page, props: object = {}, width = '30rem') =>
  page.evaluate(
    ({ evidence, props, width }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          { style: { width } },
          h('h1', null, 'Backlinks'),
          h(ui.Backlinks, {
            evidence,
            place: 'shared',
            label: 'Cited by',
            onOpen: (subject: string) => window.calls.push([subject]),
            ...props,
          }),
        ),
      )
    },
    { evidence, props, width },
  )

const list = (page: Page, name = 'Cited by') => page.getByRole('list', { name })
const rows = (page: Page) => list(page).getByRole('listitem')
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('its label names the list, and each subject citing the place is a row in link order, once, named by "label: text" or its sentence', async ({
  page,
}) => {
  await mount(page)
  await expect(page.locator('.mc-backlinks-label')).toHaveText('Cited by (3)')
  await expect(page.locator('h2, h3, h4')).toHaveCount(0)
  await expect(rows(page)).toHaveCount(3)
  await expect(rows(page).locator('.mc-source-ref')).toHaveText([
    'A claim in a sentence.',
    'Cohort size: 1,284',
    'No relation',
  ])
  await expect(
    rows(page).getByRole('button', { name: 'Cohort size: 1,284' }),
  ).toHaveCount(1)
})

test('each row is unbulleted and follows its SourceRef with a grey Chip per distinct relation, and none when it has none', async ({
  page,
}) => {
  await mount(page)
  const relation = (row: number) =>
    rows(page).nth(row).locator('.mc-chip.mc-chip-grey')
  await expect(relation(0)).toHaveText(['qualifies'])
  await expect(relation(1)).toHaveText(['supports', 'locates'])
  await expect(relation(2)).toHaveCount(0)
  await expect(rows(page).first()).toHaveCSS('list-style-type', 'none')
})

for (const scheme of ['light', 'dark'] as const)
  test(`each row is drawn as Prose draws a link, in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    for (const ref of await rows(page).locator('.mc-source-ref').all())
      await expectProseLink(ref)
  })

test('`except` leaves out the subject already open', async ({ page }) => {
  await mount(page, { except: 'size' })
  await expect(rows(page)).toHaveCount(2)
  await expect(list(page)).not.toContainText('Cohort size')
})

test('it renders nothing when no other subject cites the place', async ({
  page,
}) => {
  await mount(page, { place: 'alone', except: 'other' })
  await expect(page.locator('.mc-backlinks')).toHaveCount(0)
  await expect(page.locator('ul')).toHaveCount(0)
  await mount(page, { place: 'nowhere' })
  await expect(page.locator('.mc-backlinks')).toHaveCount(0)
})

test('a row calls onOpen with its subject, else shows its preview', async ({
  page,
}) => {
  await mount(page)
  await rows(page).getByRole('button', { name: 'Cohort size: 1,284' }).click()
  expect(await calls(page)).toEqual([['size']])
  await mount(page, { onOpen: undefined })
  await rows(page).getByRole('button', { name: 'Cohort size: 1,284' }).click()
  await expect(page.locator('.mc-source-ref-preview')).toBeVisible()
  await expect(page.locator('.mc-source-ref-preview')).toContainText(
    'the shared words',
  )
})

test('its rows take SourceRef’s words, Excerpt’s among them', async ({
  page,
}) => {
  await mount(page, {
    onOpen: undefined,
    summaryPageLabel: 'solo página {page}',
    pageOnlyLabel: 'Solo la página {page}',
  })
  await expect(
    rows(page).getByRole('button', { name: 'Cohort size: 1,284' }),
  ).toHaveAccessibleDescription('solo página 1')
  await rows(page).getByRole('button', { name: 'Cohort size: 1,284' }).click()
  await expect(page.locator('.mc-source-ref-preview')).toContainText(
    'Solo la página 1',
  )
})

test('at 375px the page does not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page, {}, 'auto')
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
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze()
        ).violations,
      ).toEqual([])
    },
  )
