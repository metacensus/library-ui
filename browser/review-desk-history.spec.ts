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
  await page.getByLabel('To version').selectOption('3')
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
    page.getByText('Change the methods, the criteria or the fields first.'),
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

test('the fields a protocol reads are revised in a group, at least one, and a change to them alone publishes', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const fields = page.getByRole('group', {
    name: 'Fields read from each paper',
  })
  await expect(fields.getByRole('checkbox')).toHaveCount(5)
  await expect(fields.getByRole('checkbox', { checked: true })).toHaveCount(5)
  for (const box of await fields.getByRole('checkbox').all())
    await box.uncheck()
  await page.getByLabel('What changed').fill('Reads nothing')
  await page.getByRole('button', { name: 'Publish version 4' }).click()
  await expect(
    page.getByText('Read at least one field from each paper.'),
  ).toBeVisible()
  // The form focuses the group's first box, through its ref.
  await expect(fields.getByRole('checkbox').first()).toBeFocused()
  await fields.getByRole('checkbox', { name: 'Odds ratio' }).check()
  await page.getByRole('button', { name: 'Publish version 4' }).click()
  await expect(
    page.getByRole('button', { name: 'Publish version 5' }),
  ).toBeVisible()
  await expect(screen(page, 'protocol').locator('del')).toContainText([
    /Participants/,
    /95% CI, upper/,
  ])
})

test('a chosen end of the comparison moves the other, not the latest', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const screenEl = screen(page, 'protocol')
  await page.getByLabel('To version').selectOption('1')
  await expect(page.getByLabel('From version')).toHaveValue('1')
  await expect(screenEl.locator('ins, del')).toHaveCount(0)
  await page.getByLabel('To version').selectOption('2')
  await expect(page.getByLabel('From version')).toHaveValue('1')
  await expect(screenEl.locator('ins')).toContainText([
    /A third settles where they disagree/,
  ])
})

test('a chosen From moves To to the version after it, the last staying put', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const screenEl = screen(page, 'protocol')
  await page.getByLabel('From version').selectOption('1')
  await expect(page.getByLabel('To version')).toHaveValue('2')
  await expect(screenEl.locator('ins')).toContainText([
    /A third settles where they disagree/,
  ])
  await page.getByLabel('From version').selectOption('3')
  await expect(page.getByLabel('To version')).toHaveValue('3')
  await expect(screenEl.locator('ins, del')).toHaveCount(0)
})

test('a revision that fails keeps what was written', async ({ page }) => {
  await page.goto('/app/#/topics/t-1/protocol')
  await page.getByLabel('What changed').fill('Raises the minimum')
  await page
    .getByLabel('Inclusion criteria, one to a line')
    .fill('A comparison group\nAt least 100 participants')
  await failNext(page)
  await page.getByRole('button', { name: 'Publish version 4' }).click()
  await expect(
    page.getByText('Not published. Your revision is still here.'),
  ).toBeVisible()
  await expect(page.getByLabel('What changed')).toHaveValue(
    'Raises the minimum',
  )
  await expect(
    page.getByLabel('Inclusion criteria, one to a line'),
  ).toHaveValue('A comparison group\nAt least 100 participants')
})

for (const [topic, stage] of [
  ['t-4', 'signed-off'],
  ['t-5', 'published'],
]) {
  test(`a ${stage} topic’s protocol is closed, with no form to revise it`, async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${topic}/protocol`)
    const screenEl = screen(page, 'protocol')
    await expect(screenEl.getByRole('note')).toContainText('protocol is closed')
    await expect(
      page.getByRole('button', { name: /Publish version/ }),
    ).toHaveCount(0)
    await expect(page.getByLabel('What changed')).toHaveCount(0)
  })
}

test('History lists the topic’s events, newest first, each thread linking to it', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/history')
  const events = page.getByRole('list', { name: 'Topic events' })
  await expect(events.locator('.mc-history-row').first()).toContainText(
    'abstained on the motion',
  )
  await expect(
    events
      .locator('.mc-history-row')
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

test('a thread that fails to open keeps what was written', async ({ page }) => {
  await page.goto('/app/#/topics/t-1/history')
  await page.getByLabel('About', { exact: true }).fill('The follow-up window')
  await page.getByLabel('First comment').fill('Is six months long enough?')
  await failNext(page)
  await page.getByRole('button', { name: 'Open the thread' }).click()
  await expect(
    page.getByText('Not opened. Your thread is still here.'),
  ).toBeVisible()
  await expect(page.getByLabel('About', { exact: true })).toHaveValue(
    'The follow-up window',
  )
  await expect(page.getByLabel('First comment')).toHaveValue(
    'Is six months long enough?',
  )
})

test('an unknown topic’s History shows the not-found screen', async ({
  page,
}) => {
  await page.goto('/app/#/topics/zz/history')
  await expect(screen(page, 'missing')).toBeVisible()
})

test('replying, opening a thread and resolving the last one lifts the sign-off hold', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/history')
  const hold = page.getByRole('note')
  await expect(hold).toHaveText(/1 open thread holds the topic’s sign-off/)

  const open = page.locator('[data-thread="t-1-th-2"]')
  await open.getByLabel('Your reply').fill('Both counts are in the table.')
  await open.getByRole('button', { name: 'Reply', exact: true }).click()
  await expect(
    open.locator('.mc-history').getByText('Both counts are in the table.'),
  ).toBeVisible()

  await page.getByLabel('About', { exact: true }).fill('The follow-up window')
  await page.getByLabel('First comment').fill('Is six months long enough?')
  await page.getByRole('button', { name: 'Open the thread' }).click()
  await expect(hold).toHaveText(/2 open threads hold/)
  const added = page.locator('[data-thread="t-1-th-3"]')
  await expect(added.getByText('Is six months long enough?')).toBeVisible()
  await settled(page)
  await expectAccessible(page)

  await open.getByRole('button', { name: 'Resolve' }).click()
  await added.getByRole('button', { name: 'Resolve' }).click()
  await expect(hold).toHaveText(/No open thread holds the topic’s sign-off/)
  await expect(open.getByText('Resolved', { exact: true })).toBeVisible()

  await page.getByRole('link', { name: 'Summary' }).click()
  const summary = screen(page, 'summary')
  await expect(summary).toBeVisible()
  await expect(
    summary.getByRole('note').filter({ hasText: 'What holds' }),
  ).not.toContainText('Sign-off waits')
  await expect(
    summary.getByRole('list').filter({ hasText: 'Not done' }),
  ).toContainText('Done: Every thread is resolved')
})
