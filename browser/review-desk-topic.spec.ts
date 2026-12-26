import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  records,
  screen,
  settled,
} from './review-desk'
import { expectInstant } from './rules/motion'

declare global {
  interface Window {
    kept: boolean
    routed: string[]
  }
}

test.use({ baseURL })
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

const count = (page: Page, choice: string) =>
  screen(page, 'votes').getByRole('meter', { name: choice })

const choice = (page: Page, label: 'For' | 'Against' | 'Abstain') =>
  screen(page, 'votes').getByRole('radio', { name: label })

const open = async (page: Page, path: string, id: string) => {
  await page.goto(`/app/#/topics/${path}`)
  await expect(screen(page, id)).toBeVisible()
  await settled(page)
}

/** The part of the stored records the edits below touch. */
type Records = {
  extractions: {
    id: string
    paper: string
    field: string
    value: string
    anchor?: string
    page?: number
  }[]
  disagreements: {
    id: string
    paper: string
    field: string
    extractions: string[]
    resolved?: { by: string; at: string; value: string }
  }[]
  threads: unknown[]
  votes: { topic: string }[]
}

/** Reopens a page on records `edit` has changed: the desk has no screen yet
 *  that makes these states, and their rules are tested on the server. */
const reopened = async (
  page: Page,
  path: string,
  id: string,
  edit: (db: Records) => void,
) => {
  await open(page, path, id)
  await page.evaluate((source) => {
    const key = 'review-desk:records:v4'
    const db = JSON.parse(sessionStorage.getItem(key)!)
    ;(0, eval)(source)(db)
    sessionStorage.setItem(key, JSON.stringify(db))
  }, edit.toString())
  await page.reload()
  await expect(screen(page, id)).toBeVisible()
  await settled(page)
}

test.describe('Overview', () => {
  test('leads with the next step, what it waits on, and where the topic stands', async ({
    page,
  }) => {
    await open(page, 't-1', 'overview')
    const overview = screen(page, 'overview')

    const stages = overview.getByRole('list', { name: 'Stage' })
    await expect(
      stages.getByRole('listitem').filter({ hasText: 'Voting' }),
    ).toHaveAttribute('aria-current', 'step')
    // Each number is an Odometer, read once and drawn once.
    await expect(overview.locator('.mc-stepper')).toContainText(
      /Step 3+ of 5+ · Voting/,
    )

    // Ada leads none of t-1, and has not voted: her step is the vote.
    const next = overview.getByRole('region', { name: 'Next step' })
    await expect(next).toContainText(
      'Vote on the motion: the topic is held by your vote.',
    )
    await expect(
      next.getByRole('link', { name: 'Vote on the motion' }),
    ).toHaveAttribute('href', /#\/topics\/t-1\/votes$/)
    await expect(
      next.getByRole('link', { name: /Resolve “The participants in/ }),
    ).toHaveAttribute('href', /#\/topics\/t-1\/discussion\?thread=t-1-th-2$/)
    await expect(next).toContainText('An open thread, 2 comments')

    // The evidence paper's value has its anchor, and says where it is found.
    const ratio = overview.getByRole('link', { name: '2.9' })
    await expect(ratio).toHaveAttribute('data-state', 'located')
    await expect(ratio).toHaveAccessibleDescription('1 place')
    await expectAccessible(page)
  })

  test('has at most one primary button', async ({ page }) => {
    for (const topic of ['t-1', 't-2', 't-3', 't-4', 't-5', 't-6']) {
      await open(page, topic, 'overview')
      await expect(
        screen(page, 'topic').locator('.mc-button-primary:not(dialog *)'),
        topic,
      ).toHaveCount(topic === 't-5' || topic === 't-6' ? 0 : 1)
    }
  })

  test('a rail link, a tab and a value’s source are routed: the router takes the click and the page is not loaded again', async ({
    page,
  }) => {
    await open(page, 't-1', 'overview')
    // The router takes a click by preventing the anchor's own navigation,
    // which is read once the click has gone through every handler.
    await page.evaluate(() => {
      window.kept = true
      window.routed = []
      addEventListener(
        'click',
        (e) => {
          const name = (e.target as Element).closest('a')?.textContent
          setTimeout(() => window.routed.push(`${name}: ${e.defaultPrevented}`))
        },
        true,
      )
    })
    const tab = page
      .getByRole('navigation', { name: 'Topic' })
      .getByRole('link', { name: /^Votes/ })
    const rail = page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: 'People' })
    const value = screen(page, 'overview').getByRole('link', { name: '2.9' })
    await value.click()
    await expect(screen(page, 'paper')).toBeVisible()
    await page.goBack()
    await tab.click()
    await expect(screen(page, 'votes')).toBeVisible()
    await rail.click()
    await expect(screen(page, 'people')).toBeVisible()
    const { kept, routed: taken } = await page.evaluate(() => ({
      kept: window.kept,
      routed: window.routed,
    }))
    expect(kept).toBe(true)
    expect(taken).toEqual(['2.9: true', 'Votes: true', 'People: true'])
  })

  test('sets the values in a table, papers by the protocol’s fields: in dispute, cited at a page, or plain', async ({
    page,
  }) => {
    await open(page, 't-1', 'overview')
    const table = screen(page, 'overview').getByRole('grid', {
      name: 'Values by paper',
    })
    const rows = table.getByRole('row')
    // A header row and a row a paper.
    await expect(rows).toHaveCount(5)
    await expect(rows.first()).toContainText('Odds ratio')
    await expect(table.getByText('In dispute')).toHaveCount(1)
    // The two papers with a file but no anchor cite a page; the fourth has no
    // file, so its values are words.
    await expect(table.locator('[data-state="page"]').first()).toBeVisible()
    await expect(
      rows.filter({ hasText: '2015 Sample' }).locator('[data-state]'),
    ).toHaveCount(0)
  })

  test('cites a settled value at the read the resolution kept', async ({
    page,
  }) => {
    // The dispute over the participants resolves to the first read; the
    // second, which comes last, has no anchor, only a page.
    await reopened(page, 't-1', 'overview', (db) => {
      const d = db.disagreements.find(
        (x) => x.paper === 'pa-1' && x.field === 'participants',
      )!
      d.resolved = {
        by: 'pe-1',
        at: '2026-03-01T00:00:00.000Z',
        value: '1,284',
      }
      const second = db.extractions.find((x) => x.id === d.extractions[1])!
      delete second.anchor
      second.page = 1
    })
    const cohort = screen(page, 'overview').getByRole('link', {
      name: '1,284',
    })
    await expect(cohort).toHaveAttribute('data-state', 'located')
  })

  test('says who acts next where the person has no step', async ({ page }) => {
    await open(page, 't-6', 'overview')
    const next = screen(page, 'overview').getByRole('region', {
      name: 'Next step',
    })
    await expect(next).toContainText('Farid Example starts extracting next.')
    await expect(next.getByRole('button')).toHaveCount(0)
    await expect(next.getByRole('link')).toHaveCount(0)
    await expectAccessible(page)
  })

  test('a signed-off topic’s step is the report, where it is published', async ({
    page,
  }) => {
    await open(page, 't-4', 'overview')
    const next = screen(page, 'overview').getByRole('region', {
      name: 'Next step',
    })
    await expect(next).toContainText(
      'Review and publish the report once every disagreement is settled.',
    )
    await expect(
      next.getByRole('link', { name: 'Review and publish the report' }),
    ).toHaveAttribute('href', /#\/topics\/t-4\/report$/)
    await expect(
      next.getByRole('link', { name: /^Settle Participants in/ }),
    ).toHaveAttribute('href', /#\/topics\/t-4\/papers\/pa-\d+$/)
  })

  test('a published topic has nothing left, and its recent activity folds after five', async ({
    page,
  }) => {
    await open(page, 't-5', 'overview')
    const overview = screen(page, 'overview')
    await expect(overview.getByRole('list', { name: 'Stage' })).toContainText(
      'done: Published',
    )
    await expect(
      overview.getByRole('region', { name: 'Next step' }),
    ).toContainText('Nothing is left to do: the report is published.')
    await expect(overview.getByText(/^Show \d+ earlier events?$/)).toBeVisible()
    await overview
      .getByRole('link', { name: 'See the whole discussion' })
      .click()
    await expect(screen(page, 'discussion')).toBeVisible()
    await expectAccessible(page)
  })

  test('shows a topic still scoping with no values', async ({ page }) => {
    await open(page, 't-6', 'overview')
    const cells = screen(page, 'overview')
      .getByRole('grid', { name: 'Values by paper' })
      .getByRole('gridcell')
    await expect(cells.filter({ hasText: /^—$/ }).first()).toBeVisible()
    await expect(cells.locator('[data-state]')).toHaveCount(0)
    await expectAccessible(page)
  })
})

test.describe('Overview steps', () => {
  /** A step's button on the page, not a confirm in a dialog still closing. */
  const step = (page: Page, name: string) =>
    screen(page, 'overview')
      .getByRole('button', { name, exact: true })
      .and(page.locator(':not(dialog *)'))
  const confirm = (page: Page, name: string) =>
    page.getByRole('alertdialog').getByRole('button', { name, exact: true })
  const stage = (page: Page, label: string) =>
    screen(page, 'overview')
      .getByRole('list', { name: 'Stage' })
      .getByRole('listitem')
      .filter({ hasText: label })

  test('a step held by a thread is soft-disabled, described by what holds it, and a press goes there', async ({
    page,
  }) => {
    await open(page, 't-3', 'overview')
    const button = step(page, 'Sign off')
    await expect(button).toHaveAttribute('aria-disabled', 'true')
    await expect(button).toHaveAccessibleDescription(
      /Not done: Resolve “The participants in/,
    )
    // A press reaches it, as a soft-disabled button stays focusable.
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(
      screen(page, 'overview').getByRole('link', {
        name: /^Resolve “The participants in/,
      }),
    ).toBeFocused()
    await expectAccessible(page)
  })

  test('opens voting on an extracting topic, and a refusal shows in place with what holds it', async ({
    page,
  }) => {
    await open(page, 't-2', 'overview')
    await expect(stage(page, 'Extracting')).toHaveAttribute(
      'aria-current',
      'step',
    )
    await step(page, 'Open voting').click()
    await expectAccessible(page)
    await confirm(page, 'Cancel').click()
    await expect(stage(page, 'Extracting')).toHaveAttribute(
      'aria-current',
      'step',
    )

    await step(page, 'Open voting').click()
    await confirm(page, 'Open voting').click()
    await expect(stage(page, 'Voting')).toHaveAttribute('aria-current', 'step')
    await expect(
      page.getByRole('region', { name: 'Notifications' }),
    ).toContainText('The topic is in voting')
    await expect(
      screen(page, 'overview').getByRole('heading', { name: 'Next step' }),
    ).toBeFocused()

    // Its threads resolved, sign-off is free; a thread opened while the
    // confirm is up holds it.
    await reopened(page, 't-2', 'overview', (db) => {
      for (const thread of db.threads as {
        topic: string
        resolved?: unknown
      }[])
        if (thread.topic === 't-2')
          thread.resolved = { by: 'pe-1', at: '2026-03-02T00:00:00.000Z' }
    })
    await step(page, 'Sign off').click()
    await page.evaluate(() => {
      const key = 'review-desk:records:v4'
      const db = JSON.parse(sessionStorage.getItem(key)!)
      db.threads.push({
        id: 't-2-th-9',
        topic: 't-2',
        about: 'The exclusion of scans',
        comments: [
          { id: '1', by: 'pe-1', at: '2026-03-01T00:00:00.000Z', body: 'Why?' },
        ],
      })
      sessionStorage.setItem(key, JSON.stringify(db))
    })
    await confirm(page, 'Sign off').click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    const refused = screen(page, 'overview')
      .getByRole('note')
      .filter({ hasText: 'Sign off was refused' })
    await expect(refused).toContainText('A thread is still open.')
    await expect(
      refused.getByRole('link', { name: 'The exclusion of scans' }),
    ).toHaveAttribute('href', /discussion\?thread=t-2-th-9$/)
    await expect(stage(page, 'Voting')).toHaveAttribute('aria-current', 'step')
    await expectAccessible(page)
  })

  test('walks a topic from scoping to signed off, each step saying so and signed by the person signed in', async ({
    page,
  }) => {
    const said = (text: string) =>
      expect(page.getByRole('region', { name: 'Notifications' })).toContainText(
        text,
      )
    await open(page, 't-11', 'overview')
    await expect(stage(page, 'Scoping')).toHaveAttribute('aria-current', 'step')

    await step(page, 'Start extracting').click()
    await confirm(page, 'Start extracting').click()
    await expect(stage(page, 'Extracting')).toHaveAttribute(
      'aria-current',
      'step',
    )
    await said('The topic is extracting')
    // The button's words swap in place to the next move.
    await expect(step(page, 'Open voting')).toBeVisible()

    await step(page, 'Open voting').click()
    await confirm(page, 'Open voting').click()
    await expect(stage(page, 'Voting')).toHaveAttribute('aria-current', 'step')
    await said('The topic is in voting')

    await step(page, 'Sign off').click()
    await confirm(page, 'Sign off').click()
    await expect(stage(page, 'Signed off')).toHaveAttribute(
      'aria-current',
      'step',
    )
    await said('The topic is signed off')
    await expect(
      screen(page, 'overview').getByRole('link', {
        name: 'Review and publish the report',
      }),
    ).toBeVisible()

    await page.goto('/app/#/topics/t-11/discussion')
    await expect(screen(page, 'discussion')).toBeVisible()
    await settled(page)
    await expect(
      screen(page, 'discussion').getByText(
        /Ada Example.*moved the topic to Signed off/,
      ),
    ).toBeVisible()
  })
})

test.describe('Tabs', () => {
  test('run in the order of the work, each counting what waits behind it as the records hold it', async ({
    page,
  }) => {
    const db = await records(page)
    await open(page, 't-1', 'overview')
    const tabs = page
      .getByRole('navigation', { name: 'Topic' })
      .getByRole('link')
    await expect(tabs).toHaveText([
      'Overview',
      'Protocol',
      /^Papers/,
      'Evidence',
      /^Votes/,
      /^Discussion/,
    ])
    const papers = new Set(
      db.papers.filter((p) => p.topic === 't-1').map((p) => p.id),
    )
    const disagreements = db.disagreements.filter(
      (d) => papers.has(d.paper) && !d.resolved,
    ).length
    const threads = db.threads.filter(
      (t) => t.topic === 't-1' && !t.resolved,
    ).length
    const named = (label: string, count: string) =>
      new RegExp(`^${label}\\s*, ${count}$`)
    await expect(tabs.nth(2)).toHaveAccessibleName(
      named(
        'Papers',
        `${disagreements} open disagreement${disagreements === 1 ? '' : 's'}`,
      ),
    )
    // Ada neither leads t-1 nor reads its papers: no vote waits on her.
    await expect(tabs.nth(4)).toHaveAccessibleName('Votes')
    await expect(tabs.nth(5)).toHaveAccessibleName(
      named('Discussion', `${threads} open thread${threads === 1 ? '' : 's'}`),
    )
  })

  test('count the vote of one who may vote, until it is cast', async ({
    page,
  }) => {
    // Ada leads t-3, in voting, and has not voted.
    await open(page, 't-3', 'overview')
    const tab = page
      .getByRole('navigation', { name: 'Topic' })
      .getByRole('link', { name: /^Votes/ })
    await expect(tab).toHaveAccessibleName(/^Votes\s*, 1 vote to cast$/)
    await tab.click()
    await choice(page, 'For').check()
    await expect(tab).toHaveAccessibleName('Votes')
  })

  test('the header holds one secondary action, the report; the report holds the audit', async ({
    page,
  }) => {
    await open(page, 't-1', 'overview')
    const header = screen(page, 'topic').locator('.mc-page-header')
    await expect(header.getByRole('link')).toHaveText([
      'Topics',
      'Read the report',
    ])
    await header.getByRole('link', { name: 'Read the report' }).click()
    await expect(screen(page, 'report')).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Audit the claims' }),
    ).toBeVisible()
  })

  test('a topic loads into a skeleton of its header and six tabs', async ({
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
    const pending = screen(page, 'pending')
    await expect(
      pending.locator('.review-desk-skeleton-tabs > span'),
    ).toHaveCount(6)
    await expect(pending.locator('[data-skeleton="title"]')).toBeVisible()
  })
})

test.describe('Papers', () => {
  test('lists each paper with what is read, by anyone and by the person, as the records hold it', async ({
    page,
  }) => {
    const db = await records(page)
    await open(page, 't-1/papers', 'papers')
    const fields = db.protocols
      .filter((p) => p.topic === 't-1')
      .reduce((a, b) => (a.version > b.version ? a : b)).fields
    const table = screen(page, 'papers').getByRole('grid', { name: 'Papers' })
    for (const paper of db.papers.filter((p) => p.topic === 't-1')) {
      const read = (by?: string) =>
        fields.filter((f) =>
          db.extractions.some(
            (x) =>
              x.paper === paper.id &&
              x.field === f &&
              (by === undefined || x.by === by),
          ),
        ).length
      const open = db.disagreements.filter(
        (d) => d.paper === paper.id && !d.resolved,
      ).length
      const row = table.getByRole('row').filter({ hasText: paper.cite })
      await expect(
        row.getByRole('meter', { name: `Fields read in ${paper.cite}` }),
      ).toHaveAttribute(
        'aria-valuetext',
        `${read()} of ${fields.length} fields`,
      )
      await expect(row).toContainText(
        `${read(db.me)} of ${fields.length} fields`,
      )
      if (open) await expect(row).toContainText(`${open} open`)
      if (paper.file)
        await expect(
          row.getByRole('link', { name: `Open ${paper.cite}` }),
        ).toHaveAttribute('href', new RegExp(`papers/${paper.id}$`))
      else await expect(row).toContainText('No PDF')
    }
    await expectAccessible(page)
  })

  test('says Extract while the topic is extracting, and a row opens its paper', async ({
    page,
  }) => {
    await open(page, 't-2/papers', 'papers')
    await screen(page, 'papers')
      .getByRole('link', { name: /^Extract from / })
      .first()
      .click()
    await expect(screen(page, 'paper')).toBeVisible()
  })
})

test.describe('Evidence', () => {
  test('plots each paper’s odds ratio against a line at no effect', async ({
    page,
  }) => {
    await open(page, 't-1/evidence', 'evidence')
    const plot = screen(page, 'evidence').getByRole('group', {
      name: /Odds ratio of each paper/,
    })
    await expect(plot).toBeVisible()
    const marks = plot.getByRole('img', { name: /odds ratio/ })
    await expect(marks).toHaveCount(4)
    await expect(plot).toContainText('No effect')
    await expect(marks.first()).toHaveAccessibleName(
      '2026 Example: odds ratio 2.9, 95% CI 1.9 to 4.4',
    )

    await screen(page, 'evidence').getByText('Show the data as a table').click()
    await expect(
      screen(page, 'evidence').getByRole('row', {
        name: '2026 Example 2.9 1.9 to 4.4',
      }),
    ).toBeVisible()
    await expectAccessible(page)
  })

  test('lists each paper left off the plot with its reason, plotted or not', async ({
    page,
  }) => {
    // One paper's odds ratio is in dispute, another's is no number.
    await reopened(page, 't-1/evidence', 'evidence', (db) => {
      const reads = (paper: string) =>
        db.extractions.filter(
          (x) => x.paper === paper && x.field === 'odds-ratio',
        )
      const [a, b] = reads('pa-1')
      db.disagreements.push({
        id: 'd-90',
        paper: 'pa-1',
        field: 'odds-ratio',
        extractions: [a!.id, b!.id],
      })
      for (const x of reads('pa-2')) x.value = '<0.001'
    })
    const evidence = screen(page, 'evidence')
    await expect(evidence.getByRole('img', { name: /odds ratio/ })).toHaveCount(
      2,
    )
    const left = evidence.getByRole('list').last().getByRole('listitem')
    await expect(left).toHaveText([
      /Settle the odds ratio$/,
      /Check the odds ratio and interval$/,
    ])
    await expect(
      left.first().getByRole('link', { name: 'Settle the odds ratio' }),
    ).toHaveAttribute('href', /#\/topics\/t-1\/papers\/pa-1$/)
  })

  test('lists the reasons where nothing is plotted', async ({ page }) => {
    await reopened(page, 't-1/evidence', 'evidence', (db) => {
      for (const paper of ['pa-1', 'pa-2', 'pa-3', 'pa-4']) {
        const [a, b] = db.extractions.filter(
          (x) => x.paper === paper && x.field === 'odds-ratio',
        )
        db.disagreements.push({
          id: `d-9${paper}`,
          paper,
          field: 'odds-ratio',
          extractions: [a!.id, b!.id],
        })
      }
    })
    const evidence = screen(page, 'evidence')
    await expect(evidence.getByText('Nothing to compare yet')).toBeVisible()
    await expect(evidence.getByRole('listitem')).toHaveCount(4)
    await expect(evidence.getByRole('listitem').first()).toContainText(
      'Settle the odds ratio',
    )
  })

  test('says so where no paper has values to compare, and opens the first paper left unplotted', async ({
    page,
  }) => {
    await open(page, 't-6/evidence', 'evidence')
    const evidence = screen(page, 'evidence')
    await expect(evidence.getByText('Nothing to compare yet')).toBeVisible()
    await expect(evidence.getByRole('group')).toHaveCount(0)
    await expectAccessible(page)
    const cite = await evidence
      .getByRole('list')
      .first()
      .getByRole('listitem')
      .first()
      .locator('span')
      .first()
      .textContent()
    await evidence.getByRole('link', { name: `Open ${cite}` }).click()
    await expect(screen(page, 'paper')).toBeVisible()
  })
})

test.describe('Votes', () => {
  test('records a vote on the choice, with no dialog, moves the tally, and keeps it on reload', async ({
    page,
  }) => {
    await open(page, 't-1/votes', 'votes')
    const votes = screen(page, 'votes')
    await expect(votes.getByText('You have not voted.')).toBeVisible()
    await expect(count(page, 'For')).toHaveAttribute('aria-valuenow', '3')
    await expectAccessible(page)

    await choice(page, 'For').check()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(votes.getByText('You voted for.')).toBeVisible()
    await expect(count(page, 'For')).toHaveAttribute('aria-valuenow', '4')
    await expect(
      page.getByText('Vote recorded'),
      'the StatusLine alone says it',
    ).toHaveCount(0)
    await expect(
      votes.getByRole('listitem').filter({ hasText: 'Ada Example' }),
    ).toContainText('for')

    await page.reload()
    await expect(screen(page, 'votes')).toBeVisible()
    await expect(page.getByText('You voted for.')).toBeVisible()
    await expect(count(page, 'For')).toHaveAttribute('aria-valuenow', '4')
    await expect(choice(page, 'For')).toBeChecked()
  })

  test('moves a changed vote between counts', async ({ page }) => {
    await open(page, 't-1/votes', 'votes')
    await choice(page, 'Against').check()
    await expect(count(page, 'Against')).toHaveAttribute('aria-valuenow', '2')
    await choice(page, 'Abstain').check()
    await expect(count(page, 'Against')).toHaveAttribute('aria-valuenow', '1')
    await expect(count(page, 'Abstain')).toHaveAttribute('aria-valuenow', '2')
  })

  test('is taken by keyboard alone', async ({ page }) => {
    await open(page, 't-1/votes', 'votes')
    const radio = choice(page, 'For')
    await radio.focus()
    await page.keyboard.press('Space')
    await expect(
      screen(page, 'votes').getByText('You voted for.'),
    ).toBeVisible()
    await expect(radio).toBeFocused()
    await expect(count(page, 'For')).toHaveAttribute('aria-valuenow', '4')
  })

  test('says a vote failed, and records it on another try', async ({
    page,
  }) => {
    await open(page, 't-1/votes', 'votes')
    await failNext(page)
    const votes = screen(page, 'votes')
    await choice(page, 'For').click()
    await expect(votes.getByRole('alert')).toContainText(
      'Your vote was not recorded',
    )
    await expect(choice(page, 'For')).not.toBeChecked()
    await expectAccessible(page)
    await votes.getByRole('button', { name: 'Try again' }).click()
    await expect(votes.getByText('You voted for.')).toBeVisible()
    await expect(count(page, 'For')).toHaveAttribute('aria-valuenow', '4')
  })

  test('draws one meter a choice, each of the votes cast, and an empty state when none is', async ({
    page,
  }) => {
    await open(page, 't-1/votes', 'votes')
    const meters = screen(page, 'votes').getByRole('meter')
    await expect(meters).toHaveCount(3)
    const read = (name: string) =>
      count(page, name).evaluate((el) => ({
        now: Number(el.getAttribute('aria-valuenow')),
        max: Number(el.getAttribute('aria-valuemax')),
        text: el.getAttribute('aria-valuetext'),
      }))
    const [forVotes, against, abstain] = await Promise.all(
      ['For', 'Against', 'Abstain'].map(read),
    )
    const cast = forVotes!.now + against!.now + abstain!.now
    for (const meter of [forVotes!, against!, abstain!])
      expect(meter.max).toBe(cast)
    expect(forVotes!.text).toBe(`${forVotes!.now} of ${cast} votes`)
    await expectAccessible(page)

    await open(page, 't-2/votes', 'votes')
    await expect(screen(page, 'votes').getByRole('meter')).toHaveCount(0)
    await expect(screen(page, 'votes').getByText('No votes yet')).toBeVisible()
    await expectAccessible(page)

    await reopened(page, 't-1/votes', 'votes', (db) => {
      db.votes = db.votes.filter((v) => v.topic !== 't-1')
    })
    await expect(
      screen(page, 'votes').getByText(
        'Choose For, Against or Abstain above to cast the first.',
      ),
    ).toBeVisible()
  })

  test('draws each voter’s chip in its choice’s family, For purple as its card and meter are', async ({
    page,
  }) => {
    await open(page, 't-1/votes', 'votes')
    const voters = screen(page, 'votes').getByRole('listitem')
    for (const [choice, family] of [
      ['for', 'purple'],
      ['against', 'red'],
      ['abstain', 'grey'],
    ])
      await expect(
        voters
          .locator('.mc-chip', { hasText: new RegExp(`^${choice}$`) })
          .first(),
      ).toHaveClass(new RegExp(`mc-chip-${family}`))
  })

  test('sets a heading twice as far from the section before as from its own', async ({
    page,
  }) => {
    await open(page, 't-1/votes', 'votes')
    const gaps = await screen(page, 'votes')
      .getByRole('heading', { name: 'Tally' })
      .evaluate((h) => {
        const box = h.getBoundingClientRect()
        const before = h.previousElementSibling!.getBoundingClientRect()
        const after = h.nextElementSibling!.getBoundingClientRect()
        return { above: box.top - before.bottom, below: after.top - box.bottom }
      })
    expect(gaps.above).toBeCloseTo(32, 0)
    expect(gaps.below).toBeCloseTo(16, 0)
  })

  test('heads with the motion, and says how many of those who may vote have, as the records hold it', async ({
    page,
  }) => {
    const db = await records(page)
    await open(page, 't-1/votes', 'votes')
    const votes = screen(page, 'votes')
    await expect(votes.getByRole('heading', { level: 2 }).first()).toHaveText(
      'Recommend genotype-guided dosing.',
    )
    const topic = db.topics.find((t) => t.id === 't-1')!
    const papers = new Set(
      db.papers.filter((p) => p.topic === 't-1').map((p) => p.id),
    )
    const eligible = new Set([
      topic.lead,
      ...db.extractions.filter((x) => papers.has(x.paper)).map((x) => x.by),
      ...db.votes.filter((v) => v.topic === 't-1').map((v) => v.by),
      ...db.people.filter((p) => p.topics?.includes('t-1')).map((p) => p.id),
    ])
    const voted = db.votes.filter((v) => v.topic === 't-1').length
    // Each number is an Odometer: read as its hidden text.
    const goal = votes.locator('.review-desk-goal')
    const said = () =>
      goal.evaluate((el) =>
        [...el.childNodes]
          .map((n) =>
            n instanceof HTMLElement
              ? n.querySelector('.mc-visually-hidden')!.textContent
              : n.textContent,
          )
          .join('')
          .replace(/\s+/g, ' '),
      )
    await expect
      .poll(said)
      .toBe(`${voted} of ${eligible.size} on this topic have voted`)
    await choice(page, 'For').check()
    await expect
      .poll(said)
      .toBe(`${voted + 1} of ${eligible.size + 1} on this topic have voted`)
  })

  test('a changed vote keeps its row, its chip crossfading', async ({
    page,
  }) => {
    await open(page, 't-1/votes', 'votes')
    const voters = screen(page, 'votes').locator('.review-desk-voters > li')
    await choice(page, 'For').check()
    await expect(voters.filter({ hasText: 'Ada Example' })).toContainText('for')
    const order = await voters.allTextContents()
    await choice(page, 'Against').check()
    await expect(voters.filter({ hasText: 'Ada Example' })).toContainText(
      'against',
    )
    // Ada comes first in the people's order, and stays there.
    await expect(voters).toHaveText(
      order.map((row) => row.replace(/^Ada Examplefor$/, 'Ada Exampleagainst')),
    )
  })

  test('a vote chosen by keyboard lands at once', async ({ page }) => {
    await open(page, 't-1/votes', 'votes')
    const radio = choice(page, 'For')
    await radio.focus()
    await page.keyboard.press('Space')
    await expectInstant(screen(page, 'votes').locator('.mc-choice'))
  })

  test('says how a vote ended once the topic is past voting, and when it opens before', async ({
    page,
  }) => {
    await open(page, 't-2/votes', 'votes')
    await expect(screen(page, 'votes').getByRole('note')).toContainText(
      'Voting opens once the papers are read and the lead opens it.',
    )
    await open(page, 't-4/votes', 'votes')
    const votes = screen(page, 'votes')
    await expect(votes.getByRole('note')).toContainText(
      /^Voting is over: the motion (carried|did not carry), \d+ for, \d+ against, \d+ abstaining\.$/,
    )
    await expect(choice(page, 'For')).toBeDisabled()
    await expectAccessible(page)
  })
})
