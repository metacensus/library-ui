import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  records,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

const table = (page: Page) => page.getByRole('grid', { name: 'Topics' })
const rows = (page: Page) =>
  table(page)
    .getByRole('row')
    .filter({ has: page.getByRole('rowheader') })
const stages = (page: Page) => page.getByRole('group', { name: 'Stage' })
const search = (page: Page) =>
  page.getByRole('searchbox', { name: 'Filter topics' })

test.describe('when the server answers at once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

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

  test('each lead has a mark, and the name is read once', async ({ page }) => {
    await page.goto('/app/#/topics')
    await expect(rows(page).first()).toBeVisible()
    const lead = rows(page).first().getByRole('gridcell').nth(1)
    await expect(lead.locator('.mc-person-mark')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    await expect(lead.getByRole('img')).toHaveCount(0)
    await expect(lead).not.toBeEmpty()
  })

  test('the paper counts align to the end in tabular numerals', async ({
    page,
  }) => {
    await page.goto('/app/#/topics')
    const header = table(page).getByRole('columnheader', { name: 'Papers' })
    const column = await header.evaluate((th) =>
      [...th.parentElement!.children].indexOf(th),
    )
    const count = rows(page).first().locator('td, th').nth(column)
    for (const cell of [header, count])
      await expect(cell).toHaveCSS('font-variant-numeric', 'tabular-nums')
    await expect(count).toHaveCSS('text-align', 'end')
  })

  test('the stage filter shows only that stage’s topics', async ({ page }) => {
    const all = (await records(page)).topics.length
    await page.getByLabel('Rows per page').selectOption('100')
    await expect(rows(page)).toHaveCount(all)
    const inVoting = rows(page).filter({
      has: page.getByRole('gridcell', { name: 'Voting', exact: true }),
    })
    const voting = await inVoting.count()
    expect(voting).toBeGreaterThan(0)
    expect(voting).toBeLessThan(all)
    await stages(page).getByText('Voting').click()
    await expect(page).toHaveURL(/[?&]stage=voting/)
    await expect(rows(page)).toHaveCount(voting)
    await expect(inVoting).toHaveCount(voting)
    await stages(page).getByText('All').click()
    await expect(rows(page)).toHaveCount(all)
  })

  test('at 375px the stage filter stays inside the page, every stage in reach', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/app/#/topics')
    await expect(rows(page).first()).toBeVisible()
    for (const stage of await stages(page).getByRole('radio').all())
      await expect(stage).toBeAttached()
    await expect(stages(page)).toBeInViewport({ ratio: 1 })
    await stages(page).getByText('Voting').click()
    await expect(page).toHaveURL(/[?&]stage=voting/)
    await expectAccessible(page)
  })

  test('a search nothing matches shows the empty state, and clears', async ({
    page,
  }) => {
    await page.goto('/app/#/topics?q=nothing%20matches%20this')
    await expect(
      table(page).getByText('No rows match “nothing matches this”.'),
    ).toBeVisible()
    await table(page).getByRole('button', { name: 'Clear filter' }).click()
    await expect(search(page)).toBeFocused()
    await expect(rows(page).first()).toBeVisible()
  })

  test('a refresh that fails keeps the rows, and says so', async ({ page }) => {
    await page.goto('/app/#/topics')
    await expect(rows(page).first()).toBeVisible()
    const rail = page.getByRole('navigation', { name: 'Sections' })
    await rail.getByRole('link', { name: 'People' }).click()
    await expect(screen(page, 'people')).toBeVisible()
    // People reads the server too, so the failure waits until it has.
    await settled(page)
    await failNext(page)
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
    await expect(table(page).getByRole('status')).toHaveText('Loading')
    await expect(
      page.locator('[aria-busy="true"]').filter({ has: table(page) }),
    ).toBeVisible()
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
