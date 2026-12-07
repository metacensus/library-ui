import { expect, test } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

// Each route of the app and the `data-route` its screen carries. A feature's
// own behaviour is tested in its own spec, review-desk-<feature>.spec.ts.
const ROUTES = [
  ['#/topics', 'topics'],
  ['#/topics/t-1', 'summary'],
  ['#/topics/t-1/evidence', 'evidence'],
  ['#/topics/t-1/votes', 'votes'],
  ['#/topics/t-1/protocol', 'protocol'],
  ['#/topics/t-1/history?thread=t-1-th-2', 'history'],
  ['#/topics/t-1/papers/pa-1', 'paper'],
  ['#/topics/t-1/report', 'report'],
  ['#/topics/t-1/audit', 'audit'],
  ['#/people', 'people'],
  ['#/settings', 'settings'],
  ['#/nowhere', 'missing'],
  ['#/topics/t-0', 'missing'],
] as const

test('/app/ opens on the topics', async ({ page }) => {
  await page.goto('/app/')
  await expect(page).toHaveURL(/\/app\/#\/topics$/)
  await expect(screen(page, 'topics')).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Sections' }).getByRole('link', {
      name: 'Topics',
    }),
  ).toHaveAttribute('aria-current', 'true')
})

for (const [path, id] of ROUTES) {
  test(`${path} opens on ${id}, accessible`, async ({ page }) => {
    await page.goto(`/app/${path}`)
    await expect(screen(page, id)).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })
}

test('a topic’s tabs mark the one shown', async ({ page }) => {
  await page.goto('/app/#/topics/t-1/votes')
  const tabs = page.getByRole('navigation', { name: 'Topic' })
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Votes')
  await tabs.getByRole('link', { name: 'Summary' }).click()
  await expect(page).toHaveURL(/#\/topics\/t-1$/)
  await expect(screen(page, 'summary')).toBeVisible()
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Summary')
})

test('the rail marks People on its pages', async ({ page }) => {
  await page.goto('/app/#/people')
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await expect(rail.getByRole('link', { name: 'People' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await expect(rail.getByRole('link', { name: 'Topics' })).not.toHaveAttribute(
    'aria-current',
    'true',
  )
})

test('a route whose loader is slow shows the pending screen', async ({
  page,
}) => {
  await page.goto('/app/#/topics')
  await expect(screen(page, 'topics')).toBeVisible()
  await page.evaluate(() => {
    sessionStorage.setItem(
      'review-desk:server',
      JSON.stringify({ latency: 60_000, failures: 0 }),
    )
    location.hash = '#/topics/t-1'
  })
  // The router shows its pending screen only after a delay of its own, so the
  // wait is longer than any default of its.
  await expect(screen(page, 'pending').getByRole('status')).toBeVisible({
    timeout: 15_000,
  })
})

test('a loader that fails shows the router’s error state, whose retry loads the screen', async ({
  page,
}) => {
  await page.goto('/app/#/topics')
  await expect(screen(page, 'topics')).toBeVisible()
  // The topic's loader is the next request; this one fails.
  await failNext(page)
  await page.evaluate(() => {
    location.hash = '#/topics/t-1'
  })
  const failed = screen(page, 'failed')
  await expect(failed.getByRole('alert')).toContainText('did not load')
  await expectAccessible(page)
  await failed.getByRole('button', { name: 'Try again' }).click()
  await expect(screen(page, 'summary')).toBeVisible()
  await expect(failed).toHaveCount(0)
})
