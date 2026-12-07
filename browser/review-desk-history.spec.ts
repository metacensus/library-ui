import { expect, test } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

const THREAD = '[data-thread="t-1-th-1"]'

test('Protocol shows who made each version and what the latest changed', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const versions = page.getByRole('list', { name: 'Who changed the protocol' })
  await expect(versions.getByRole('listitem')).toHaveCount(3)
  await expect(versions.getByRole('listitem').last()).toContainText('Version 3')

  const screenEl = screen(page, 'protocol')
  await expect(screenEl.locator('ins')).toContainText([
    /Reports the outcome at six months or later/,
  ])
  await expect(screenEl.locator('del')).toHaveCount(0)

  await page.getByLabel('From version').selectOption('1')
  await expect(screenEl.locator('ins')).toContainText([
    /A third settles where they disagree/,
    /Published since 2000/,
    /Reports the outcome at six months or later/,
  ])
  await page.getByLabel('To version').selectOption('1')
  await expect(screenEl.locator('ins, del')).toHaveCount(0)
  await settled(page)
  await expectAccessible(page)
})

test('revising the protocol publishes the next version, and only a change', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const publish = page.getByRole('button', { name: 'Publish version 4' })
  await publish.click()
  await expect(page.getByText('Say what changed.')).toBeVisible()
  await page.getByLabel('What changed').fill('Nothing yet')
  await publish.click()
  await expect(
    page.getByText('Change the methods or the criteria first.'),
  ).toBeVisible()

  await page
    .getByLabel('Inclusion criteria, one to a line')
    .fill('A comparison group\nAt least 100 participants')
  await page.getByLabel('What changed').fill('Raises the minimum')
  await publish.click()
  await expect(
    page.getByRole('button', { name: 'Publish version 5' }),
  ).toBeVisible()

  const versions = page.getByRole('list', { name: 'Who changed the protocol' })
  await expect(versions.getByRole('listitem').last()).toContainText(
    'Version 4 by',
  )
  await expect(versions.getByRole('listitem').last()).toContainText(
    'Raises the minimum',
  )
  const changes = screen(page, 'protocol')
  await expect(changes.locator('ins')).toContainText([
    /At least 100 participants/,
  ])
  await expect(changes.locator('del')).toContainText([
    /Reports the outcome at six months or later/,
  ])
  await expectAccessible(page)
})

test('History lists the topic’s events, newest first, each thread linking to it', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/history')
  const events = page.getByRole('list', { name: 'Topic events' })
  await expect(events.getByRole('listitem').first()).toContainText(
    'abstained on the motion',
  )
  await expect(
    events
      .getByRole('listitem')
      .filter({ hasText: 'moved the topic to Voting' }),
  ).toHaveCount(1)
  await events
    .getByRole('link', { name: 'The inclusion criteria' })
    .first()
    .click()
  await expect(page).toHaveURL(/#\/topics\/t-1\/history\?thread=t-1-th-1$/)
  await expect(page.locator(THREAD)).toHaveAttribute('aria-current', 'location')
})

for (const how of ['cold load', 'reload']) {
  test(`a thread’s link, on a ${how}, shows that thread open and outlined`, async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-1/history?thread=t-1-th-1')
    if (how === 'reload') await page.reload()
    const thread = page.locator(THREAD)
    // It is resolved, so it is folded until the link opens it.
    await expect(thread.getByText('No: the protocol asks for 50')).toBeVisible()
    await expect(thread).toHaveAttribute('aria-current', 'location')
    await expect(thread).toHaveCSS('outline-style', 'solid')
    await expect(page.locator('[data-thread="t-1-th-2"]')).not.toHaveAttribute(
      'aria-current',
      'location',
    )
    await expect(page.getByText('The abstract and the table')).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })
}

test('replying, opening a thread and resolving the last one lifts the sign-off hold', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/history')
  const hold = page.getByRole('note')
  await expect(hold).toHaveText(/1 open thread holds the topic’s sign-off/)

  const open = page.locator('[data-thread="t-1-th-2"]')
  await open.getByLabel('Your reply').fill('Both counts are in the table.')
  await open.getByRole('button', { name: 'Reply', exact: true }).click()
  await expect(open.getByText('Both counts are in the table.')).toBeVisible()

  await page.getByLabel('About', { exact: true }).fill('The follow-up window')
  await page.getByLabel('First comment').fill('Is six months long enough?')
  await page.getByRole('button', { name: 'Open the thread' }).click()
  await expect(hold).toHaveText(/2 open threads hold/)
  const added = page.locator('[data-thread="t-1-th-3"]')
  await expect(added.getByText('Is six months long enough?')).toBeVisible()

  await open.getByRole('button', { name: 'Resolve' }).click()
  await added.getByRole('button', { name: 'Resolve' }).click()
  await expect(hold).toHaveText(/No open thread holds the topic’s sign-off/)
  await expect(open.getByText('Resolved', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Summary' }).click()
  await expect(screen(page, 'summary')).toBeVisible()
})
