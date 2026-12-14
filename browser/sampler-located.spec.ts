import { expect, test } from '@playwright/test'

test.use({
  baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
})

test('/pdf-reader lists what Node located, the words OCR read, and both misses', async ({
  page,
}) => {
  await page.goto('/pdf-reader')
  const located = page.locator('#located')
  const rows = located.locator('table.provenance tbody tr')
  const mark = (id: string) =>
    located.locator(`[data-mark="located:${id}"] .mc-pdf-shape`).first()
  // The reader opens its document once it is in view, and is busy until then.
  const opened = located.locator('.mc-pdf-reader[aria-busy="false"]')
  await located.scrollIntoViewIfNeeded()

  await opened.waitFor()
  await expect(mark('quote')).toBeVisible()
  await expect(rows).toHaveCount(2)
  await expect(rows.first().locator('td').nth(2)).toHaveText('locate')
  await expect(located.locator('[data-mark^="located:"]')).toHaveCount(2)
  await expect(located.locator('[data-mark="located:number"]')).toHaveCount(1)

  await located.getByRole('radio', { name: /A scan with no text/ }).check()
  await opened.waitFor()
  await expect(mark('ocr')).toBeVisible()
  await expect(rows).toHaveCount(1)
  const cells = rows.first().locator('td')
  await expect(cells.nth(2)).toHaveText('locate')
  await expect(cells.nth(3)).toContainText('tesseract.js')
  await expect(cells.nth(4)).not.toBeEmpty()
  await expect(cells.nth(5)).toHaveText('0.8')
  await expect(located.locator('[data-mark^="located:"]')).toHaveCount(1)
  await located.getByText('The words OCR read').click()
  await expect(located.locator('details pre').first()).toContainText(
    'Zoul char gra pot dis fi dul bu gom mou gat',
  )

  const misses = located.locator('.misses li')
  await expect(misses).toHaveCount(2)
  await expect(misses.filter({ hasText: 'missing' })).toHaveCount(1)
  await expect(misses.filter({ hasText: 'no-text' })).toContainText('page 1, 2')
})
