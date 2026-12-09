import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

const contributors = (page: Page) =>
  page.getByRole('list', { name: 'Contributors' })
const invite = (page: Page) =>
  page.getByRole('dialog', { name: 'Invite a contributor' })
const tellMe = (page: Page) =>
  page.getByRole('group', { name: 'Tell me about' })

test.describe('when the server answers at once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('People shows each contributor with their work linked, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await expect(
      contributors(page).getByRole('heading', { name: 'Ada Example' }),
    ).toBeVisible()
    await expect(contributors(page).getByRole('heading')).toHaveCount(8)
    await settled(page)
    await expectAccessible(page)
  })

  test('a contributor’s topic is a link to it', async ({ page }) => {
    await page.goto('/app/#/people')
    const work = page.getByRole('list', { name: 'Bram Sample’s work' })
    await work.getByRole('link', { name: /^Topic: Genotype-guided/ }).click()
    await expect(screen(page, 'summary')).toBeVisible()
    await expect(page).toHaveURL(/#\/topics\/t-1$/)
  })

  test('Invite opens a form whose errors name what to fix, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await page.getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page)).toBeVisible()
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page).getByText('Enter their name.')).toBeVisible()
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris')
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page).getByLabel('Email')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(invite(page).getByText(/Enter an email address/)).toBeVisible()
    await expectAccessible(page)
  })

  test('an invited person joins the list, and a reload keeps them', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    const opener = page.getByRole('button', { name: 'Invite' })
    // By key: a click does not focus a button in WebKit.
    await opener.focus()
    await page.keyboard.press('Enter')
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    await invite(page).getByLabel('Role').selectOption('Statistician')
    await invite(page).getByLabel('Work').selectOption('both')
    await invite(page).getByLabel('Bio (optional)').fill('Counts carefully.')
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page)).toBeHidden()
    await expect(opener).toBeFocused()
    const iris = contributors(page).getByRole('heading', {
      name: 'Iris Specimen',
    })
    await expect(iris).toBeVisible()
    await expect(contributors(page).getByRole('heading')).toHaveCount(9)
    await page.reload()
    await expect(iris).toBeVisible()
    await expect(contributors(page).getByRole('heading')).toHaveCount(9)
    await opener.click()
    await expect(invite(page).getByLabel('Name')).toHaveValue('')
  })

  test('inviting an email already on the list says so and adds no one', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await page.getByRole('button', { name: 'Invite' }).click()
    await invite(page).getByLabel('Name').fill('Another Ada')
    await invite(page).getByLabel('Email').fill('ada@example.org')
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page).getByRole('alert')).toHaveText(
      'ada@example.org is already invited.',
    )
    // A fresh form, so the alert below comes from this submit alone.
    await invite(page).getByRole('button', { name: 'Close' }).click()
    await page.getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page).getByRole('alert')).toHaveCount(0)
    await invite(page).getByLabel('Name').fill('Another Ada')
    await invite(page).getByLabel('Email').fill(' Ada@Example.org ')
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page).getByRole('alert')).toHaveText(
      'ada@example.org is already invited.',
    )
    await invite(page).getByRole('button', { name: 'Close' }).click()
    await expect(contributors(page).getByRole('heading')).toHaveCount(8)
  })

  test('an invite that fails says so and keeps the form', async ({ page }) => {
    await page.goto('/app/#/people')
    await expect(contributors(page).getByRole('heading')).toHaveCount(8)
    await settled(page)
    await page.getByRole('button', { name: 'Invite' }).click()
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    await failNext(page)
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(invite(page).getByRole('alert')).toBeVisible()
    await expect(invite(page).getByLabel('Name')).toHaveValue('Iris Specimen')
    await expect(invite(page).getByLabel('Email')).toHaveValue(
      'iris@example.org',
    )
    await invite(page).getByRole('button', { name: 'Close' }).click()
    await expect(contributors(page).getByRole('heading')).toHaveCount(8)
  })

  test('a failed Save says so and keeps the choices', async ({ page }) => {
    await page.goto('/app/#/settings')
    const save = page.getByRole('button', { name: 'Save' })
    await expect(save).toBeDisabled()
    await tellMe(page).getByRole('button', { name: 'Votes' }).click()
    await expect(save).toBeEnabled()
    await settled(page)
    await failNext(page)
    await save.click()
    await expect(page.getByRole('alert')).toContainText(/\S/)
    await expect(
      tellMe(page).getByRole('button', { pressed: true }),
    ).toHaveText(['Votes', 'Threads', 'Disagreements'])
    await expect(save).toBeEnabled()
  })

  test('an invite in flight keeps its dialog open against Escape', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await expect(contributors(page).getByRole('heading')).toHaveCount(8)
    await settled(page)
    await page.getByRole('button', { name: 'Invite' }).click()
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    // The people are in; now the server turns slow, so the write waits.
    await page.evaluate(() =>
      sessionStorage.setItem(
        'review-desk:server',
        JSON.stringify({ latency: 60_000, failures: 0 }),
      ),
    )
    await invite(page).getByRole('button', { name: 'Invite' }).click()
    await expect(
      invite(page).getByRole('button', { name: 'Inviting' }),
    ).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(invite(page)).toBeVisible()
    await expect(invite(page).getByLabel('Name')).toHaveValue('Iris Specimen')
  })

  test('Settings shows the display and the notifications, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    await expect(
      page.getByRole('heading', { name: 'Notifications' }),
    ).toBeVisible()
    await expect(
      tellMe(page).getByRole('button', { pressed: true }),
    ).toHaveText(['Threads', 'Disagreements'])
    await settled(page)
    await expectAccessible(page)
  })

  test('the notifications save with the button, and a reload keeps them', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    await tellMe(page).getByRole('button', { name: 'Votes' }).click()
    await tellMe(page).getByRole('button', { name: 'Threads' }).click()
    await page.reload()
    await expect(
      tellMe(page).getByRole('button', { pressed: true }),
    ).toHaveText(['Threads', 'Disagreements'])
    await tellMe(page).getByRole('button', { name: 'Votes' }).click()
    await tellMe(page).getByRole('button', { name: 'Threads' }).click()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(
      page.getByRole('status').filter({ hasText: 'Saved' }),
    ).toBeVisible()
    await page.reload()
    await expect(
      tellMe(page).getByRole('button', { pressed: true }),
    ).toHaveText(['Votes', 'Disagreements'])
  })

  test('the display choice applies and a reload keeps it', async ({ page }) => {
    await page.goto('/app/#/settings')
    await page.getByRole('radio', { name: 'Dark' }).check()
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.reload()
    await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
    await expect(page.locator('html')).toHaveClass(/dark/)
  })
})

test.describe('when the server fails once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 1 }))

  test('Settings shows the error state, whose retry loads them', async ({
    page,
  }) => {
    await page.goto('/app/#/settings')
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('This screen did not load.')
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(screen(page, 'settings')).toBeVisible()
    await expect(tellMe(page)).toBeVisible()
  })
})

test.describe('while the server is slow', () => {
  test.beforeEach(({ page }) =>
    answering(page, { latency: 60_000, failures: 0 }),
  )

  test('People holds on the loading state', async ({ page }) => {
    await page.goto('/app/#/people')
    await expect(
      page.getByRole('status').filter({ hasText: 'Loading' }),
    ).toBeVisible()
    await expect(contributors(page)).toHaveCount(0)
  })
})
