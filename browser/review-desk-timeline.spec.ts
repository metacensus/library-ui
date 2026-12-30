import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

const thread = (page: Page, id: string) => page.locator(`[data-thread="${id}"]`)

test('Discussion reads the Timeline and each thread, and Protocol the Attribution of each version', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/discussion')
  await expect(
    page.getByRole('heading', { level: 2, name: 'What happened', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('list', { name: 'Topic events' })).toBeVisible()
  await expect(page.locator('[data-thread]')).toHaveCount(2)
  await settled(page)
  await expectAccessible(page)

  await page.getByRole('link', { name: 'Protocol' }).click()
  await expect(
    screen(page, 'protocol').getByRole('list', {
      name: 'Who changed the protocol',
    }),
  ).toBeVisible()
  await settled(page)
  await expectAccessible(page)
})

for (const id of ['t-1-th-1', 't-1-th-2']) {
  test(`an event linking to ${id} outlines it, and keeps the screen`, async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-1/discussion')
    const target = thread(page, id)
    await expect(target).not.toHaveAttribute('aria-current', 'location')
    await page
      .getByRole('list', { name: 'Topic events' })
      .locator(`a[href$="thread=${id}"]`)
      .first()
      .click()
    await expect(page).toHaveURL(new RegExp(`\\?thread=${id}$`))
    await expect(target).toHaveAttribute('aria-current', 'location')
    await expect(target).toHaveCSS('outline-style', 'solid')
    await expect(target).toHaveCSS('outline-width', '3px')
    await expect(
      page.getByRole('heading', {
        level: 2,
        name: 'What happened',
        exact: true,
      }),
    ).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })
}
