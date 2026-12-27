import { expect, test } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  records,
  screen,
} from './review-desk'

test.use({ baseURL, viewport: { width: 375, height: 812 } })
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

test('a Drawer is read accessible the moment it shows, its fade waited out', async ({
  page,
}) => {
  const db = await records(page)
  const paper = db.papers.find((p) => p.file)!
  await page.goto(`/app/#/topics/${paper.topic}/papers/${paper.id}`)
  await expect(screen(page, 'paper')).toBeVisible()
  const values = page
    .getByRole('region', { name: 'Values read', exact: true })
    .getByRole('button')
  await expect(values, 'the paper has a value to open').not.toHaveCount(0)
  await values.first().click()
  await expect(page.getByRole('dialog', { name: 'The paper' })).toBeVisible()
  await expectAccessible(page)
})
