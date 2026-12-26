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
  ['#/work', 'work'],
  ['#/topics', 'topics'],
  ['#/topics/t-1', 'overview'],
  ['#/topics/t-1/protocol', 'protocol'],
  ['#/topics/t-1/papers', 'papers'],
  ['#/topics/t-1/evidence', 'evidence'],
  ['#/topics/t-1/votes', 'votes'],
  ['#/topics/t-1/discussion?thread=t-1-th-2', 'discussion'],
  ['#/topics/t-1/history?thread=t-1-th-2', 'discussion'],
  ['#/topics/t-1/papers/pa-1', 'paper'],
  ['#/topics/t-1/report', 'report'],
  ['#/topics/t-1/audit', 'audit'],
  ['#/people', 'people'],
  ['#/settings', 'settings'],
  ['#/nowhere', 'missing'],
  ['#/topics/t-0', 'missing'],
] as const

test('/app/ opens on Your work, in a shell naming who the desk acts as, with a way back to the sampler', async ({
  page,
}) => {
  await page.goto('/app/')
  await expect(page).toHaveURL(/\/app\/#\/work$/)
  await expect(screen(page, 'work')).toBeVisible()
  await expect(
    page.getByRole('navigation', { name: 'Sections' }).getByRole('link', {
      name: /^Your work/,
    }),
  ).toHaveAttribute('aria-current', 'page')
  const header = page.getByRole('banner')
  await expect(header).toContainText('You are Ada Example')
  await expect(
    header.getByRole('link', { name: 'Back to the Sampler' }),
  ).toHaveAttribute('href', '/')
})

test('the rail runs Your work, Topics, People, then Settings at its end', async ({
  page,
}) => {
  await page.goto('/app/#/topics')
  await expect(
    page.getByRole('navigation', { name: 'Sections' }).getByRole('link'),
  ).toHaveText([/^Your work/, 'Topics', 'People', 'Settings'])
})

test('a screen reached in the app takes focus to its heading; the first screen and a topic’s tabs move none', async ({
  page,
}) => {
  await page.goto('/app/#/work')
  await expect(screen(page, 'work')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).not.toBeFocused()
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await rail.getByRole('link', { name: 'Topics' }).click()
  await expect(
    page.getByRole('heading', { name: 'Topics', level: 1 }),
  ).toBeFocused()
  await page.goto('/app/#/topics/t-1/votes')
  const tabs = page.getByRole('navigation', { name: 'Topic' })
  const overview = tabs.getByRole('link', { name: 'Overview' })
  await overview.focus()
  await page.keyboard.press('Enter')
  await expect(screen(page, 'overview')).toBeVisible()
  await expect(overview).toBeFocused()
})

for (const path of ['#/work', '#/topics', '#/settings'])
  test(`${path} holds at most one primary button`, async ({ page }) => {
    await page.goto(`/app/${path}`)
    await settled(page)
    expect(
      await page.getByRole('main').locator('.mc-button-primary').count(),
    ).toBeLessThanOrEqual(1)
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
  await expect(tabs.locator('[aria-current="page"]')).toHaveText(/^Votes/)
  await tabs.getByRole('link', { name: 'Overview' }).click()
  await expect(page).toHaveURL(/#\/topics\/t-1$/)
  await expect(screen(page, 'overview')).toBeVisible()
  await expect(tabs.locator('[aria-current="page"]')).toHaveText('Overview')
})

test('the rail marks People on its pages', async ({ page }) => {
  await page.goto('/app/#/people')
  const rail = page.getByRole('navigation', { name: 'Sections' })
  await expect(rail.getByRole('link', { name: 'People' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(rail.getByRole('link', { name: 'Topics' })).not.toHaveAttribute(
    'aria-current',
    'page',
  )
})

test('the app sets its text on the type scale, body at 1.5 and headings at 1.2', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const protocol = screen(page, 'protocol')
  const type = (name: string, level: number) =>
    protocol
      .getByRole('heading', { name, level, exact: true })
      .evaluate((h) => {
        const { fontSize, lineHeight } = getComputedStyle(h)
        return parseFloat(lineHeight) / parseFloat(fontSize)
      })
  await expect(
    protocol.getByRole('heading', { name: 'Protocol', level: 2 }),
  ).toHaveCSS('font-size', '24px')
  await expect(
    protocol.getByRole('heading', {
      name: 'Versions',
      level: 3,
      exact: true,
    }),
  ).toHaveCSS('font-size', '20px')
  expect(await type('Protocol', 2)).toBeCloseTo(1.2)
  expect(await type('Versions', 3)).toBeCloseTo(1.2)
  await expect(page.locator('body')).toHaveCSS('line-height', '24px')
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
  // The router shows its pending screen after its 500 ms defaultPendingMs.
  await expect(screen(page, 'pending').getByRole('status')).toBeVisible({
    timeout: 5_000,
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
  await expect(screen(page, 'overview')).toBeVisible()
  await expect(failed).toHaveCount(0)
})

test('a failed screen keeps the shell, and its way on is the person’s work', async ({
  page,
}) => {
  await page.goto('/app/#/topics')
  await expect(screen(page, 'topics')).toBeVisible()
  await failNext(page)
  await page.evaluate(() => {
    location.hash = '#/settings'
  })
  const failed = screen(page, 'failed')
  await expect(failed.getByRole('alert')).toContainText(
    'The server did not answer.',
  )
  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible()
  await failed.getByRole('link', { name: 'Go to your work' }).click()
  await expect(screen(page, 'work')).toBeVisible()
})

test('the missing screen leads to the person’s work', async ({ page }) => {
  await page.goto('/app/#/nowhere')
  await screen(page, 'missing')
    .getByRole('link', { name: 'Go to your work' })
    .click()
  await expect(screen(page, 'work')).toBeVisible()
})
