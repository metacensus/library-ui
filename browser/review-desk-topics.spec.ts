import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

const table = (page: Page) => page.getByRole('grid', { name: 'Topics' })
/** The topics' rows: each is headed by its topic. */
const rows = (page: Page) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader') })
const stages = (page: Page) => page.getByRole('group', { name: 'Stage' })
const search = (page: Page) =>
  page.getByRole('searchbox', { name: 'Filter rows' })

test.describe('when the server answers at once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('the topics show their rows, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    await page.goto('/app/#/topics')
    await expect(rows(page).first()).toBeVisible()
    await settled(page)
    await expectAccessible(page)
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

  test('a refresh that fails keeps the rows, and says so', async ({ page }) => {
    await page.goto('/app/#/topics')
    await expect(rows(page).first()).toBeVisible()
    await page.evaluate(() =>
      sessionStorage.setItem(
        'review-desk:server',
        JSON.stringify({ latency: 0, failures: 1 }),
      ),
    )
    const rail = page.getByRole('navigation', { name: 'Sections' })
    await rail.getByRole('link', { name: 'People' }).click()
    await expect(screen(page, 'people')).toBeVisible()
    await rail.getByRole('link', { name: 'Topics' }).click()
    await expect(page.getByRole('alert')).toContainText(
      'The topics did not refresh',
    )
    await expect(rows(page).first()).toBeVisible()
  })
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
    await expect(table(page)).toHaveCount(0)
    await expectAccessible(page)
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(rows(page).first()).toBeVisible()
    await expect(alert).toHaveCount(0)
  })
})
