import { expect, test } from '@playwright/test'

test.use({
  baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
})

test('/pdf-reader lists what Node located, the words OCR read, and both misses', async ({
  page,
}) => {
  await page.goto('/pdf-reader')
  const located = page.locator('#located')
  const table = located.locator('table.provenance')
  await table.scrollIntoViewIfNeeded()
  await expect(table).toBeVisible()

  // A located mark is drawn on the text layer's paper.
  await expect(
    located.locator('[data-mark="located:quote"] .mc-pdf-shape').first(),
  ).toBeVisible()
  await expect(
    table.getByRole('row', { name: /A phrase in the text layer/ }),
  ).toContainText('locate')
  await expect(table.locator('tbody tr')).toHaveCount(2)

  // An OCR mark is drawn on the scan, with the words OCR read beside it.
  await located.getByRole('radio', { name: /A scan with no text/ }).check()
  await expect(
    located.locator('[data-mark="located:ocr"] .mc-pdf-shape').first(),
  ).toBeVisible()
  await expect(table.locator('tbody tr')).toHaveCount(1)
  await expect(table.locator('tbody tr')).toContainText('tesseract.js')
  await located.getByText('The words OCR read').click()
  await expect(located.locator('details pre').first()).toContainText(
    'Zoul char gra pot dis fi dul bu gom mou gat',
  )

  // Misses are listed, never drawn.
  const misses = located.locator('.misses li')
  await expect(misses).toHaveCount(2)
  await expect(misses.filter({ hasText: 'missing' })).toHaveCount(1)
  await expect(misses.filter({ hasText: 'no-text' })).toContainText('page 1, 2')
  await expect(located.locator('[data-mark^="located:missing"]')).toHaveCount(0)
  await expect(located.locator('[data-mark^="located:no-text"]')).toHaveCount(0)
})
