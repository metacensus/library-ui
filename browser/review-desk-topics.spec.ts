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
/** The first row's cell under the column `header`. */
const firstCell = async (page: Page, header: string) => {
  const column = await table(page)
    .getByRole('columnheader', { name: header })
    .evaluate((th) => [...th.parentElement!.children].indexOf(th))
  return rows(page).first().locator('td, th').nth(column)
}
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
    const lead = await firstCell(page, 'Lead')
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
    const count = await firstCell(page, 'Papers')
    for (const cell of [header, count])
      await expect(cell).toHaveCSS('font-variant-numeric', 'tabular-nums')
    await expect(count).toHaveCSS('text-align', 'end')
  })

  test('the stage filter shows only the stages chosen, each counting its topics, and the toolbar counts the rows', async ({
    page,
  }) => {
    const { topics } = await records(page)
    const all = topics.length
    const at = (stage: string) =>
      topics.filter((t) => t.stages.at(-1)!.stage === stage).length
    await page.getByLabel('Rows per page').selectOption('100')
    await expect(rows(page)).toHaveCount(all)
    // The count as a reader hears it: an Odometer's rolling digits are hidden.
    const total = () =>
      page.locator('.mc-data-table-total').evaluate((el) => {
        const copy = el.cloneNode(true) as Element
        copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
        return copy.textContent!.trim()
      })
    await expect.poll(total).toBe(`${all} topics`)
    for (const [stage, label] of [
      ['voting', 'Voting'],
      ['signed-off', 'Signed off'],
    ] as const)
      await expect(stages(page).getByText(label)).toContainText(
        String(at(stage)),
      )
    await stages(page).getByText('Voting').click()
    await expect(page).toHaveURL(/[?&]stage=/)
    await expect(rows(page)).toHaveCount(at('voting'))
    await expect.poll(total).toBe(`${at('voting')} of ${all} topics`)
    await stages(page).getByText('Published').click()
    await expect(rows(page)).toHaveCount(at('voting') + at('published'))
    await stages(page).getByText('Voting').click()
    await stages(page).getByText('Published').click()
    await expect(rows(page)).toHaveCount(all)
  })

  test('a row opens its topic, and each shows its next step and the values read', async ({
    page,
  }) => {
    await page.goto('/app/#/topics?q=genotype')
    const row = rows(page).first()
    await expect(row).toContainText('Vote on the motion')
    await expect(
      row.getByRole('meter', {
        name: 'Values read in Genotype-guided dosing and severe toxicity',
      }),
    ).toHaveAttribute('aria-valuetext', /^\d+ of \d+ values read$/)
    await row.getByRole('gridcell').nth(1).click()
    await expect(screen(page, 'overview')).toBeVisible()
  })

  test('at 375px the stage filter stays inside the page, every stage in reach', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto('/app/#/topics')
    await expect(rows(page).first()).toBeVisible()
    for (const stage of await stages(page).getByRole('checkbox').all())
      await expect(stage).toBeAttached()
    await expect(stages(page)).toBeInViewport({ ratio: 1 })
    await stages(page).getByText('Voting').click()
    await expect(page).toHaveURL(/[?&]stage=/)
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
    await expect(table(page).getByRole('link')).toHaveCount(0)
    await expectAccessible(page)
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(rows(page).first()).toBeVisible()
    await expect(alert).toHaveCount(0)
  })
})
