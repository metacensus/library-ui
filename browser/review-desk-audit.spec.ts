import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  records,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

const first = 't-1'
const showIn = (page: Page, text: string | RegExp) =>
  page
    .getByRole('listitem')
    .filter({ hasText: text })
    .getByRole('button', { name: 'Show in the paper' })
    .first()

test.describe('the audit screen', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a claim whose paper has no copy says nothing in the paper is known for it', async ({
    page,
  }) => {
    const db = await records(page)
    const bare = db.papers.find((p) => p.topic === first && !p.file)!
    await page.goto(`/app/#/topics/${first}/audit`)
    await expect(screen(page, 'audit')).toBeVisible()
    await showIn(page, `${bare.cite} enrolled`).click()
    await expect(page.getByRole('region', { name: 'The paper' })).toContainText(
      /Nothing in the paper is known for/,
    )
    await settled(page)
    await expectAccessible(page)
  })

  test('its breadcrumb leads back to the report, and its one action reads it', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${first}/audit`)
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' })
    await expect(crumbs.getByRole('link')).toHaveText([
      'Topics',
      /\S/,
      'Report',
    ])
    await expect(
      page.locator('.mc-page-header .mc-button'),
      'one action',
    ).toHaveText(['Read the report'])
    await crumbs.getByRole('link', { name: 'Report' }).click()
    await expect(screen(page, 'report')).toBeVisible()
  })

  test.describe('at 375px', () => {
    test.use({ viewport: { width: 375, height: 812 } })

    test('"Show in the paper" opens a Drawer, and closing it returns focus to the card’s button', async ({
      page,
    }) => {
      await page.goto(`/app/#/topics/${first}/audit`)
      await expect(screen(page, 'audit')).toBeVisible()
      const opener = showIn(page, /2026 Example enrolled/)
      await opener.click()
      const drawer = page.getByRole('dialog', { name: 'The paper' })
      await expect(drawer).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
      await expect(opener).toBeFocused()
      await settled(page)
      await expectAccessible(page)
    })
  })
})
