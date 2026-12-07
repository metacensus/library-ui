import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test.use({
  baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
})

/** Sets the fake server's switches once, before the app first asks it. */
const answering = (page: Page, switches: object) =>
  page.addInitScript((value) => {
    if (!sessionStorage.getItem('review-desk:server')) {
      sessionStorage.setItem('review-desk:server', value)
    }
  }, JSON.stringify(switches))

const table = (page: Page) => page.getByRole('grid', { name: 'Topics' })
/** The topics' rows: each is headed by its topic. */
const rows = (page: Page) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader') })
const stages = (page: Page) => page.getByRole('group', { name: 'Stage' })
const search = (page: Page) =>
  page.getByRole('searchbox', { name: 'Filter rows' })

// Each route of the app, and the heading it opens on.
const ROUTES = [
  ['#/topics', 'Topics'],
  ['#/topics/t-1', 'Summary'],
  ['#/topics/t-1/evidence', 'Evidence'],
  ['#/topics/t-1/votes', 'Votes'],
  ['#/topics/t-1/protocol', 'Protocol'],
  ['#/topics/t-1/history?thread=t-1-th-2', 'History'],
  ['#/topics/t-1/papers/pa-1', 'Paper'],
  ['#/topics/t-1/report', 'Report'],
  ['#/topics/t-1/audit', 'Audit'],
  ['#/people', 'People'],
  ['#/settings', 'Settings'],
  ['#/nowhere', 'Screen not found'],
  ['#/topics/t-0', 'Screen not found'],
] as const

test('/app/ opens on the topics', async ({ page }) => {
  await page.goto('/app/')
  await expect(page).toHaveURL(/\/app\/#\/topics$/)
  await expect(rows(page).first()).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Sections' }).getByRole('link', {
      name: 'Topics',
    }),
  ).toHaveAttribute('aria-current', 'true')
})

for (const [path, heading] of ROUTES) {
  test(`${path} opens on ${heading}, with no axe violation in light and dark and no sideways scroll at 375px`, async ({
    page,
  }) => {
    await page.goto(`/app/${path}`)
    await expect(
      page.getByRole('heading', { name: heading, exact: true }),
    ).toBeVisible()
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, colorScheme).toEqual([])
    }
    await page.setViewportSize({ width: 375, height: 812 })
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
      'the page scrolls sideways at 375px',
    ).toBeLessThanOrEqual(0)
  })
}

test('a topic’s tabs mark the one shown', async ({ page }) => {
  await page.goto('/app/#/topics/t-1/votes')
  const tabs = page.getByRole('navigation', { name: 'Topic' })
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Votes')
  await tabs.getByRole('link', { name: 'Summary' }).click()
  await expect(page).toHaveURL(/#\/topics\/t-1$/)
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Summary')
})

test('search finds a topic by its words, and keeps them in the address', async ({
  page,
}) => {
  await page.goto('/app/#/topics')
  await expect(rows(page).first()).toBeVisible()
  await search(page).fill('genotype')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText(
    'Genotype-guided dosing and severe toxicity',
  )
  await expect(page).toHaveURL(/[?&]q=genotype/)
  await page.reload()
  await expect(search(page)).toHaveValue('genotype')
  await expect(rows(page)).toHaveCount(1)
})

test('the stage filter shows only that stage’s topics', async ({ page }) => {
  await page.goto('/app/#/topics')
  const status = page.locator('.mc-pager-status')
  /** How many topics the list holds, once it says. */
  const total = async () => {
    await expect(status).toHaveText(/ of \d+$/)
    return Number(/ of (\d+)$/.exec(await status.innerText())![1])
  }
  const all = await total()
  await stages(page).getByText('Voting').click()
  await expect(page).toHaveURL(/[?&]stage=voting/)
  await expect(status).not.toHaveText(new RegExp(` of ${all}$`))
  const voting = await total()
  expect(voting).toBeLessThan(all)
  await expect(rows(page)).toHaveCount(voting)
  await expect(rows(page).locator('.mc-status-chip')).toHaveText(
    Array(voting).fill('Voting'),
  )
  await stages(page).getByText('All').click()
  await expect(status).toHaveText(new RegExp(` of ${all}$`))
})

test('a search nothing matches shows the empty state, and clears', async ({
  page,
}) => {
  await page.goto('/app/#/topics?q=nothing%20matches%20this')
  const empty = table(page).locator('.mc-empty')
  await expect(empty).toContainText('No rows match “nothing matches this”.')
  await empty.getByRole('button', { name: 'Clear filter' }).click()
  await expect(search(page)).toBeFocused()
  await expect(rows(page).first()).toBeVisible()
})

test.describe('while the server is slow', () => {
  test.beforeEach(({ page }) =>
    answering(page, { latency: 60_000, failures: 0 }),
  )

  test('the topics show the loading state', async ({ page }) => {
    await page.goto('/app/#/topics')
    await expect(table(page).locator('.mc-loading')).toBeVisible()
    await expect(page.locator('.mc-data-table')).toHaveAttribute(
      'aria-busy',
      'true',
    )
  })
})

test.describe('when the server fails once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 1 }))

  test('the topics show the error state, whose retry loads them', async ({
    page,
  }) => {
    await page.goto('/app/#/topics')
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('The topics did not load.')
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, colorScheme).toEqual([])
    }
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(rows(page).first()).toBeVisible()
    await expect(alert).toHaveCount(0)
  })
})
