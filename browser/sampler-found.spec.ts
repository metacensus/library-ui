import { expect, test } from '@playwright/test'
import { sampler } from './origins'

test.use({
  baseURL: sampler,
})

const accented = 'A note with accents and hyphens'

async function find(page: import('@playwright/test').Page, query: string) {
  const form = page.locator('.pdf-find-sampler')
  await form.getByLabel('Paper').selectOption({ label: accented })
  await form.getByLabel('Query').fill(query)
  await form.getByRole('button', { name: 'Find' }).click()
}

test('/pdf-reader finds an accented word and a word split by a hyphen at the end of a line', async ({
  page,
}) => {
  await page.goto('/pdf-reader')
  const said = page.locator('.pdf-find-said')
  const pages = page.locator('.pdf-find-pages li')
  for (const [query, exact] of [
    ['PLAET KE', 'Plaët ke'],
    ['chengoumpour', 'cheng-\noumpour'],
    ['highlighted', 'high-\nlighted'],
  ] as const) {
    await find(page, query)
    await expect(said).toHaveText('1 match')
    await expect(pages).toHaveCount(1)
    await expect(pages.first()).toContainText(`[${exact}]`)
  }
})

test('/pdf-reader says when a find fails', async ({ page }) => {
  await page.goto('/pdf-reader')
  await page.route('**/papers/accented.pdf', (route) => route.abort())
  await find(page, 'brâul')
  await expect(page.locator('.pdf-find-said')).toHaveText(
    'The find failed: the paper could not be read.',
  )
})
