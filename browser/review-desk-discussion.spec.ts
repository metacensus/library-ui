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
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

const THREAD = '[data-thread="t-1-th-1"]'

/** Opens the protocol with its form, as "Revise the protocol" does. */
const revise = async (page: Page, topic = 't-1') => {
  await page.goto(`/app/#/topics/${topic}/protocol`)
  await screen(page, 'protocol')
    .getByRole('button', { name: 'Revise the protocol' })
    .click()
}

/** Opens the composer a thread is opened from. */
const compose = (page: Page) =>
  page.locator('summary', { hasText: 'Open a thread' }).click()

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

test('the protocol reads first; revising swaps it for the form beside a preview, and Cancel swaps it back', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/protocol')
  const protocol = screen(page, 'protocol')
  await expect(
    protocol.getByRole('heading', { name: 'Version 3', level: 3 }),
  ).toBeVisible()
  const read = protocol.getByRole('region', { name: 'Version 3' })
  await expect(read).toContainText('Reports the outcome at six months or later')
  await protocol.getByRole('button', { name: 'Revise the protocol' }).click()
  await expect(read).toHaveCount(0)
  const preview = protocol.getByRole('region', {
    name: 'What version 4 changes',
  })
  await expect(preview).toHaveText(/Nothing has changed yet\./)
  await page
    .getByLabel('Inclusion criteria, one to a line')
    .fill('A comparison group')
  await expect(preview.locator('del')).toContainText([/At least 50/])
  await expectAccessible(page)
  await protocol.getByRole('button', { name: 'Cancel' }).click()
  await expect(
    protocol.getByRole('button', { name: 'Revise the protocol' }),
  ).toBeFocused()
  await expect(page.getByLabel('What changed')).toHaveCount(0)
})

test('revising the protocol publishes the next version, and only a change', async ({
  page,
}) => {
  await revise(page)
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
    screen(page, 'protocol').getByRole('heading', { name: 'Version 4' }),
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
  await revise(page)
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
    screen(page, 'protocol').getByRole('heading', { name: 'Version 4' }),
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
  await revise(page)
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
      screenEl.getByRole('button', { name: 'Revise the protocol' }),
    ).toHaveCount(0)
    await expect(
      page.getByRole('button', { name: /Publish version/ }),
    ).toHaveCount(0)
    await expect(page.getByLabel('What changed')).toHaveCount(0)
  })
}

test('Discussion lists the topic’s events, newest first, each thread linking to it', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/discussion')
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
  await expect(page).toHaveURL(/#\/topics\/t-1\/discussion\?thread=t-1-th-1$/)
  await expect(page.locator(THREAD)).toHaveAttribute('aria-current', 'location')
})

for (const how of ['cold load', 'reload']) {
  test(`a thread’s link, on a ${how}, shows that thread open and outlined`, async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-1/discussion?thread=t-1-th-1')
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
  await page.goto('/app/#/topics/t-1/discussion')
  await compose(page)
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

test('an unknown topic’s Discussion shows the not-found screen', async ({
  page,
}) => {
  await page.goto('/app/#/topics/zz/discussion')
  await expect(screen(page, 'missing')).toBeVisible()
})

test('replying, opening a thread and resolving the last one lifts the sign-off hold', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/discussion')
  const hold = page.getByRole('note')
  await expect(hold).toHaveText(/1 open thread holds the topic’s sign-off/)

  const open = page.locator('[data-thread="t-1-th-2"]')
  await open.getByLabel('Your reply').fill('Both counts are in the table.')
  await open.getByRole('button', { name: 'Reply', exact: true }).click()
  await expect(
    open.locator('.mc-history').getByText('Both counts are in the table.'),
  ).toBeVisible()

  await compose(page)
  await page.getByLabel('About', { exact: true }).fill('The follow-up window')
  await page
    .getByLabel('On (optional)')
    .selectOption({ label: 'Protocol version 3' })
  await page.getByLabel('First comment').fill('Is six months long enough?')
  await page.getByRole('button', { name: 'Open the thread' }).click()
  await expect(hold).toHaveText(/2 open threads hold/)
  const added = page.locator('[data-thread="t-1-th-3"]')
  await expect(added.getByText('Is six months long enough?')).toBeVisible()
  // It arrives at the top, growing in, and takes focus.
  await expect(page.locator('[data-thread]').first()).toHaveAttribute(
    'data-thread',
    't-1-th-3',
  )
  await expect(added).toBeFocused()
  await settled(page)
  await expectAccessible(page)

  await open.getByRole('button', { name: 'Resolve' }).click()
  await added.getByRole('button', { name: 'Resolve' }).click()
  await expect(hold).toHaveText(/No open thread holds the topic’s sign-off/)
  // Resolved, they fold away with the other.
  await expect(
    page.locator('summary', { hasText: '3 resolved threads' }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Overview' }).click()
  const overview = screen(page, 'overview')
  await expect(overview).toBeVisible()
  await expect(
    overview.getByRole('region', { name: 'Next step' }),
  ).not.toContainText('What sign-off waits on')
})

test('the open threads come first, the resolved folded under their count, then what happened', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-1/discussion')
  const discussion = screen(page, 'discussion')
  await expect(discussion.locator('[data-thread="t-1-th-2"]')).toBeVisible()
  const resolved = discussion.locator('details', {
    has: page.locator('summary', { hasText: '1 resolved thread' }),
  })
  await expect(resolved).not.toHaveAttribute('open')
  await expect(page.locator(THREAD)).toBeHidden()
  const order = await discussion
    .locator('[data-thread], h2')
    .evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-thread') ?? el.textContent),
    )
  expect(order).toEqual(['t-1-th-2', 't-1-th-1', 'What happened'])
})

test('a topic with no thread says so, and its action opens the composer', async ({
  page,
}) => {
  await page.goto('/app/#/topics/t-6/discussion')
  const discussion = screen(page, 'discussion')
  await expect(discussion.getByText('No one has opened a thread')).toBeVisible()
  await discussion.getByRole('button', { name: 'Open a thread' }).click()
  await expect(page.getByLabel('About', { exact: true })).toBeFocused()
  await settled(page)
  await expectAccessible(page)
})
