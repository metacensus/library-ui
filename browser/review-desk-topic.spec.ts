import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  screen,
  settled,
} from './review-desk'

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

test.describe('Summary', () => {
  test('shows a topic held by a thread and a disagreement, and where its values come from', async ({
    page,
  }) => {
    await open(page, 't-1', 'summary')
    const summary = screen(page, 'summary')

    await expect(summary.getByRole('list', { name: 'Stage' })).toBeVisible()
    await expect(
      summary
        .getByRole('list', { name: 'Stage' })
        .getByRole('listitem')
        .filter({ hasText: 'Voting' }),
    ).toHaveAttribute('aria-current', 'step')

    const held = summary.getByRole('note').filter({ hasText: 'What holds' })
    await expect(held).toContainText('Sign-off waits on 1 open thread')
    await expect(
      held.getByRole('link', { name: /The participants in/ }),
    ).toHaveAttribute('href', /#\/topics\/t-1\/history\?thread=t-1-th-2$/)
    await expect(held).toContainText('Publishing waits on 1 unresolved')
    await expect(
      held.getByRole('link', {
        name: 'Participants in 2026 Example',
        exact: true,
      }),
    ).toHaveAttribute('href', /#\/topics\/t-1\/papers\/pa-1$/)

    const checks = summary.getByRole('list').filter({ hasText: 'Not done' })
    await expect(checks).toContainText('Done: The topic has reached voting')
    await expect(checks).toContainText('Not done: Every thread is resolved')

    // The evidence paper's value has its anchor: focusing it previews the place.
    const ratio = summary.getByRole('link', { name: '2.9' })
    await expect(ratio).toHaveAttribute('data-state', 'located')
    await ratio.focus()
    await expect(page.getByText('1 place')).toBeVisible()
    await ratio.blur()
    await expectAccessible(page)
  })

  test('a rail link, a tab and a value’s source are routed: the router takes the click and the page is not loaded again', async ({
    page,
  }) => {
    await open(page, 't-1', 'summary')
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
      .getByRole('link', { name: 'Votes' })
    const rail = page
      .getByRole('navigation', { name: 'Sections' })
      .getByRole('link', { name: 'People' })
    const value = screen(page, 'summary').getByRole('link', { name: '2.9' })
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

  test('shows a value in dispute as such, one with only a page by its page, and one with no place as plain words', async ({
    page,
  }) => {
    await open(page, 't-1', 'summary')
    const papers = screen(page, 'summary')
      .getByRole('term')
      .filter({ hasText: 'Participants' })
      .locator('xpath=following-sibling::dd')
      .getByRole('listitem')
    await expect(papers).toHaveCount(4)
    await expect(papers.filter({ hasText: 'In dispute' })).toHaveCount(1)
    // The two papers with a file but no anchor cite a page; the fourth has no
    // file, so its value is words.
    await expect(papers.getByRole('link')).toHaveCount(2)
    await expect(papers.locator('[data-state="page"]')).toHaveCount(2)
  })

  test('cites a settled value at the read the resolution kept', async ({
    page,
  }) => {
    // The dispute over the participants resolves to the first read; the
    // second, which comes last, has no anchor, only a page.
    await reopened(page, 't-1', 'summary', (db) => {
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
    const cohort = screen(page, 'summary').getByRole('link', { name: '1,284' })
    await expect(cohort).toHaveAttribute('data-state', 'located')
  })

  test('says nothing of sign-off once a topic is signed off, though a thread opens later', async ({
    page,
  }) => {
    await reopened(page, 't-4', 'summary', (db) => {
      db.threads.push({
        id: 't-4-th-9',
        topic: 't-4',
        about: 'A question after sign-off',
        comments: [
          { id: '1', by: 'pe-1', at: '2026-03-01T00:00:00.000Z', body: 'Why?' },
        ],
      })
    })
    const held = screen(page, 'summary')
      .getByRole('note')
      .filter({ hasText: 'What holds' })
    await expect(held).toContainText('Publishing waits on')
    await expect(held).not.toContainText('Sign-off waits')
    await expect(
      screen(page, 'summary').getByRole('list').filter({ hasText: 'Not done' }),
    ).not.toContainText('Not done: Every thread is resolved')
  })

  test('has no Notice once a topic is published', async ({ page }) => {
    await open(page, 't-5', 'summary')
    await expect(screen(page, 'summary').getByRole('note')).toHaveCount(0)
    await expect(
      screen(page, 'summary').getByRole('list', { name: 'Stage' }),
    ).toContainText('done: Published')
    await expectAccessible(page)
  })

  test('shows a topic still scoping with no values', async ({ page }) => {
    await open(page, 't-6', 'summary')
    await expect(
      screen(page, 'summary')
        .getByRole('term')
        .filter({ hasText: 'Participants' })
        .locator('xpath=following-sibling::dd'),
    ).toHaveText('—Not given')
    await expectAccessible(page)
  })
})

test.describe('Summary steps', () => {
  /** A step's button on the page, not a confirm in a dialog still closing. */
  const step = (page: Page, name: string) =>
    screen(page, 'summary')
      .getByRole('button', { name, exact: true })
      .and(page.locator('xpath=self::*[not(ancestor::dialog)]'))
  const confirm = (page: Page, name: string) =>
    page.getByRole('alertdialog').getByRole('button', { name, exact: true })
  const stage = (page: Page, label: string) =>
    screen(page, 'summary')
      .getByRole('list', { name: 'Stage' })
      .getByRole('listitem')
      .filter({ hasText: label })

  test('opens voting on an extracting topic, and refuses sign-off while a thread is open', async ({
    page,
  }) => {
    await open(page, 't-2', 'summary')
    await expect(stage(page, 'Extracting')).toHaveAttribute(
      'aria-current',
      'step',
    )
    await expectAccessible(page)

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

    await reopened(page, 't-2', 'summary', (db) => {
      db.threads.push({
        id: 't-2-th-9',
        topic: 't-2',
        about: 'The exclusion of scans',
        comments: [
          { id: '1', by: 'pe-1', at: '2026-03-01T00:00:00.000Z', body: 'Why?' },
        ],
      })
    })
    await step(page, 'Sign off').click()
    await confirm(page, 'Sign off').click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    const summary = screen(page, 'summary')
    await expect(summary.getByRole('alert')).toContainText(
      'Sign off was refused: A thread is still open.',
    )
    await expect(
      summary
        .getByRole('note')
        .filter({ hasText: 'What holds' })
        .getByRole('link', { name: 'The exclusion of scans' }),
    ).toBeVisible()
    await expect(stage(page, 'Voting')).toHaveAttribute('aria-current', 'step')
    await expectAccessible(page)
  })

  test('walks a topic from scoping to published, each step saying so and signed by the person signed in', async ({
    page,
  }) => {
    const said = (text: string) =>
      expect(page.getByRole('region', { name: 'Notifications' })).toContainText(
        text,
      )
    await open(page, 't-6', 'summary')
    await expect(stage(page, 'Scoping')).toHaveAttribute('aria-current', 'step')

    await step(page, 'Start extracting').click()
    await confirm(page, 'Start extracting').click()
    await expect(stage(page, 'Extracting')).toHaveAttribute(
      'aria-current',
      'step',
    )
    await said('The topic is extracting')

    await step(page, 'Open voting').click()
    await confirm(page, 'Open voting').click()
    await expect(stage(page, 'Voting')).toHaveAttribute('aria-current', 'step')
    await said('The topic is in voting')
    await expect(
      screen(page, 'summary').getByRole('heading', { name: 'State' }),
    ).toBeFocused()

    // Nothing holds it once its threads and disagreements are settled.
    await reopened(page, 't-6', 'summary', (db) => {
      const stamp = { by: 'pe-1', at: '2026-03-02T00:00:00.000Z' }
      for (const thread of db.threads as {
        topic: string
        resolved?: unknown
      }[]) {
        if (thread.topic === 't-6') thread.resolved = stamp
      }
    })
    await step(page, 'Sign off').click()
    await confirm(page, 'Sign off').click()
    await expect(stage(page, 'Signed off')).toHaveAttribute(
      'aria-current',
      'step',
    )
    await said('The topic is signed off')

    await step(page, 'Publish').click()
    await confirm(page, 'Publish').click()
    await expect(stage(page, 'Published')).toContainText('done')
    await said('The topic is published')
    await expect(
      screen(page, 'summary').getByRole('heading', { name: 'State' }),
    ).toBeFocused()
    await expect(screen(page, 'summary').getByRole('button')).toHaveCount(0)

    await page.goto('/app/#/topics/t-6/history')
    await expect(screen(page, 'history')).toBeVisible()
    await settled(page)
    await expect(
      screen(page, 'history').getByText(
        /Ada Example.*moved the topic to Published/,
      ),
    ).toBeVisible()
  })

  test('refuses to publish a signed-off topic while a disagreement is unresolved, and offers nothing once published', async ({
    page,
  }) => {
    await open(page, 't-4', 'summary')
    await step(page, 'Publish').click()
    await confirm(page, 'Publish').click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(screen(page, 'summary').getByRole('alert')).toContainText(
      'Publish was refused: A disagreement is unresolved.',
    )
    // A refusal repeats itself, so it offers no retry.
    await expect(
      screen(page, 'summary').getByRole('button', { name: 'Try again' }),
    ).toHaveCount(0)
    await expectAccessible(page)

    await open(page, 't-5', 'summary')
    await expect(screen(page, 'summary').getByRole('button')).toHaveCount(0)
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
    await expect(left).toHaveText([/: in dispute$/, /: not a number above 0$/])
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
      'in dispute',
    )
  })

  test('lists what each paper has read, field by field, and a reader’s value opens the paper, routed', async ({
    page,
  }) => {
    await open(page, 't-1/evidence', 'evidence')
    const tree = screen(page, 'evidence').getByRole('tree', {
      name: 'What each paper has read',
    })
    const papers = tree.locator('[aria-level="1"]')
    await expect(papers.first()).toHaveAccessibleName(/^2026 Example: /)
    for (const name of await papers.allTextContents()) {
      expect(name).toMatch(/: (every field read|\d+ fields? not read)$/)
    }
    await page.evaluate(() => {
      window.kept = true
    })
    await papers.first().focus()
    await page.keyboard.press('ArrowRight')
    await expect(papers.first()).toHaveAttribute('aria-expanded', 'true')
    await expect(tree.locator('[aria-level="2"]')).toHaveCount(5)
    await page.keyboard.press('o')
    await expect(
      tree.getByRole('treeitem', { name: 'Odds ratio' }),
    ).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    const value = tree.locator('[aria-level="3"]').first()
    await expect(value).toBeFocused()
    await expect(value).toHaveAccessibleName(/^2\.9, read by /)
    await expectAccessible(page)
    await page.keyboard.press('Enter')
    await expect(screen(page, 'paper')).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.kept)).toBe(true)
  })

  test('says so where no paper has values to compare, and opens the first paper left unplotted', async ({
    page,
  }) => {
    await open(page, 't-6/evidence', 'evidence')
    const evidence = screen(page, 'evidence')
    await expect(evidence.getByText('Nothing to compare yet')).toBeVisible()
    await expect(evidence.getByRole('group')).toHaveCount(0)
    await expectAccessible(page)
    const first = await evidence
      .getByRole('list')
      .first()
      .getByRole('listitem')
      .first()
      .textContent()
    const cite = first!.slice(0, first!.lastIndexOf(':'))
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

  test('closes once the topic is past voting', async ({ page }) => {
    await open(page, 't-4/votes', 'votes')
    const votes = screen(page, 'votes')
    await expect(votes.getByRole('note')).toContainText(
      'Voting is open while a topic is in voting; this one is signed off.',
    )
    await expect(choice(page, 'For')).toBeDisabled()
    await expectAccessible(page)
  })
})
