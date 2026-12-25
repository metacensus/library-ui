import { expect, test, type Page } from '@playwright/test'
import { expectFadeOnly, hold, stops } from './rules/motion'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  type Records,
  records,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

/** Replaces the stored notification setting, as a hand-edited store would. */
const storeNotify = async (page: Page, notify: unknown) => {
  await records(page)
  await page.evaluate((value) => {
    const key = 'review-desk:records:v4'
    const db = JSON.parse(sessionStorage.getItem(key)!)
    db.notify = value
    sessionStorage.setItem(key, JSON.stringify(db))
  }, notify)
  await page.reload()
}

const tellMe = (page: Page) =>
  page.getByRole('group', { name: 'Tell me about' })
const pill = (page: Page, name: string) =>
  tellMe(page).locator('.mc-pill', { hasText: name })
const pressed = (page: Page) => tellMe(page).locator('.mc-pill:has(:checked)')
const notifications = (page: Page) =>
  page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Notifications' }),
  })
/** The notice a failed save raises: StatusLine keeps an empty alert region
 *  in the page in every state. */
const notSaved = (page: Page) =>
  notifications(page).getByRole('alert').filter({ hasText: /\S/ })
const saved = (page: Page) =>
  notifications(page).getByRole('status').filter({ hasText: 'Saved' })
const stored = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(sessionStorage.getItem('review-desk:server') ?? '{}'),
  )

test.describe('when the server answers at once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('Settings shows the display, the notifications and the pretend server, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    for (const name of ['Display', 'Notifications', 'Pretend server'])
      await expect(page.getByRole('heading', { name })).toBeVisible()
    await expect(pressed(page)).toHaveText(['Threads', 'Disagreements'])
    await settled(page)
    await expectAccessible(page)
  })

  test('a notification choice saves as it is made, with no Save button, and a reload keeps it', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    await expect(
      page.getByRole('button', { name: 'Save notifications' }),
    ).toHaveCount(0)
    await pill(page, 'Threads').click()
    await expect(saved(page)).toBeVisible()
    await page.reload()
    await expect(pressed(page)).toHaveText(['Disagreements'])
  })

  test('a save that fails puts the choice back, and says so beside it with a retry that saves it', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    await settled(page)
    await failNext(page)
    await pill(page, 'Threads').click()
    const failed = notSaved(page)
    await expect(failed).toContainText('Not saved')
    await expect(pressed(page)).toHaveText(['Threads', 'Disagreements'])
    await failed.getByRole('button', { name: 'Try again' }).click()
    await expect(saved(page)).toBeVisible()
    await expect(failed).toHaveCount(0)
    await expect(pressed(page)).toHaveText(['Disagreements'])
  })

  test('the status swaps from Saving to Saved in place, a fade alone under reduced motion', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    await settled(page)
    await stops(page, async () => {
      await hold(page)
      await pill(page, 'Threads').click()
      await expectFadeOnly(notifications(page).locator('.mc-swap'))
      await page.reload()
    })
  })

  test('a kind of notification the setting leaves out is not toasted when it happens, and the others still are', async ({
    page,
  }) => {
    const toasts = page.getByRole('region', { name: 'Notifications' })
    await page.goto('/app/#/settings')
    await pill(page, 'Threads').click()
    await expect(saved(page)).toBeVisible()

    await page.goto('/app/#/topics/t-1/history')
    await page
      .locator('[data-thread="t-1-th-2"]')
      .getByRole('button', { name: 'Resolve' })
      .click()
    await expect(
      page
        .locator('[data-thread="t-1-th-2"]')
        .getByText('Resolved', { exact: true }),
    ).toBeVisible()
    await expect(toasts).not.toContainText('Thread resolved')

    await page.goto('/app/#/topics/t-1/papers/pa-1')
    await page
      .getByRole('radiogroup', { name: 'Participants' })
      .getByRole('radio', { name: 'Keep the first' })
      .click()
    await expect(toasts).toContainText('Disagreement settled')
    await expect(toasts).not.toContainText('Thread resolved')
  })

  test('a resolved thread is toasted while the setting has Threads', async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-1/history')
    await page
      .locator('[data-thread="t-1-th-2"]')
      .getByRole('button', { name: 'Resolve' })
      .click()
    await expect(
      page.getByRole('region', { name: 'Notifications' }),
    ).toContainText('Thread resolved')
  })

  test('a setting that cannot be read toasts every kind, as a new desk does', async ({
    page,
  }) => {
    await storeNotify(page, null)
    await page.goto('/app/#/topics/t-1/history')
    await page
      .locator('[data-thread="t-1-th-2"]')
      .getByRole('button', { name: 'Resolve' })
      .click()
    await expect(
      page.getByRole('region', { name: 'Notifications' }),
    ).toContainText('Thread resolved')
  })

  test('a stored set holding unknown kinds shows its known ones, and a change writes back only known kinds', async ({
    page,
  }) => {
    await storeNotify(page, ['votes', 'threads', 'stages'])
    await page.goto('/app/#/settings')
    await expect(pressed(page)).toHaveText(['Threads'])
    await pill(page, 'Disagreements').click()
    await expect(saved(page)).toBeVisible()
    expect(
      ((await records(page)) as Records & { notify: string[] }).notify,
    ).toEqual(['threads', 'disagreements'])
  })

  test('the display choice applies and a reload keeps it', async ({ page }) => {
    await page.goto('/app/#/settings')
    await page.getByRole('main').getByText('Dark', { exact: true }).click()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(page.locator('html')).toHaveClass(/dark/)
  })

  test('the pretend server answers after the time chosen, and fails as many requests as are asked, counting them down', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    const server = page.getByRole('article').filter({
      has: page.getByRole('heading', { name: 'Pretend server' }),
    })
    await server.getByText('2s', { exact: true }).click()
    expect(await stored(page)).toEqual({ latency: 2000, failures: 0 })
    await server.getByText('0', { exact: true }).click()
    const fail = server.getByRole('button', { name: 'Fail the next request' })
    await fail.click()
    await fail.click()
    await expect(server).toContainText('The next 2 requests will fail')
    expect(await stored(page)).toEqual({ latency: 0, failures: 2 })
    await pill(page, 'Threads').click()
    await expect(server).toContainText('The next 1 request will fail')
    await expect(notSaved(page)).toBeVisible()
  })

  test('at most one primary button shows on Settings', async ({ page }) => {
    await page.goto('/app/#/settings')
    await expect(screen(page, 'settings')).toBeVisible()
    expect(
      await page.getByRole('main').locator('.mc-button-primary').count(),
    ).toBeLessThanOrEqual(1)
  })
})

test.describe('when the server fails once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 1 }))

  test('Settings shows the error state, whose retry loads them', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('This screen did not load')
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(screen(page, 'settings')).toBeVisible()
    await expect(tellMe(page)).toBeVisible()
  })
})

test.describe('while the server is slow', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 1500, failures: 0 }))

  test('Settings load into a skeleton of their screen, its title bar where the heading lands', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    const bar = screen(page, 'pending').locator('[data-skeleton="title"]')
    await expect(bar).toBeVisible()
    const skeleton = (await bar.boundingBox())!
    const heading = page.getByRole('heading', { name: 'Settings', level: 1 })
    await expect(heading).toBeVisible()
    const loaded = (await heading.boundingBox())!
    expect(Math.abs(skeleton.y - loaded.y)).toBeLessThanOrEqual(4)
    expect(Math.abs(skeleton.height - loaded.height)).toBeLessThanOrEqual(4)
  })
})
