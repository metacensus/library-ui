import { expect, test, type Page } from '@playwright/test'
import { expectFadeOnly, hold, landed, release, slow } from './rules/motion'
import { answering, baseURL, records, screen, settled } from './review-desk'

test.use({ baseURL })
test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

const KEY = 'review-desk:records:v4'

const FIELDS: Record<string, string> = {
  participants: 'Participants',
  events: 'Participants with the outcome',
  'odds-ratio': 'Odds ratio',
  'ci-low': '95% CI, lower',
  'ci-high': '95% CI, upper',
}

/** The lead's move on the Overview, and its confirm. */
async function move(page: Page, topic: string, label: string) {
  await page.goto(`/app/#/topics/${topic}`)
  await expect(screen(page, 'overview')).toBeVisible()
  await screen(page, 'overview')
    .getByRole('button', { name: label, exact: true })
    .and(page.locator(':not(dialog *)'))
    .click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: label, exact: true })
    .click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
}

/** The stored records the completion panel's facts are read from. */
type Stored = {
  papers: { id: string; topic: string }[]
  extractions: { paper: string; field: string }[]
  votes: { topic: string; choice: string }[]
  topics: { id: string; stages: { stage: string; at: string }[] }[]
}

const stored = (page: Page): Promise<Stored> =>
  page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)!), KEY)

test('a topic is walked from scoping to published as the person signed in, ending on what was published', async ({
  page,
}) => {
  const db = await records(page)
  const topic = db.topics.find(
    (t) => t.lead === db.me && t.stages.at(-1)!.stage === 'scoping',
  )!
  expect(topic, 'the seed has a scoping topic the person leads').toBeDefined()
  const paper = db.papers.find((p) => p.topic === topic.id && p.file)!
  const fields = db.protocols
    .filter((p) => p.topic === topic.id)
    .reduce((a, b) => (a.version > b.version ? a : b)).fields
  const other = db.people.find((p) => p.id !== db.me && p.role === 'Extractor')!
  // Another extractor has read the paper's first field; the person's own
  // read will differ from it.
  await page.evaluate(
    ({ key, read }) => {
      const records = JSON.parse(sessionStorage.getItem(key)!)
      records.extractions.push(read)
      sessionStorage.setItem(key, JSON.stringify(records))
    },
    {
      key: KEY,
      read: {
        id: 'x-flow',
        paper: paper.id,
        field: fields[0]!,
        value: '1',
        by: other.id,
        at: new Date().toISOString(),
        page: 1,
      },
    },
  )

  // 1. Start extracting.
  await move(page, topic.id, 'Start extracting')

  // 2. Extract every field of one paper, each record moving to the next.
  await page.goto(`/app/#/topics/${topic.id}/papers/${paper.id}`)
  const form = page.getByRole('region', { name: 'Extract a value' })
  const options = form.getByRole('group', { name: 'Field' }).getByRole('radio')
  await expect(options).toHaveCount(fields.length)
  await expect(options.first()).toBeChecked()
  for (let i = 0; i < fields.length; i++) {
    await form.getByLabel('Value').fill(String(i + 2))
    await form.getByRole('button', { name: 'Record value' }).click()
    if (i < fields.length - 1) await expect(options.nth(i + 1)).toBeChecked()
  }
  await expect(form).toContainText('You’ve read every field on this paper.')
  await expect(form.getByRole('link', { name: /^Next paper: / })).toBeVisible()

  // 3. Settle the disagreement the first read made.
  await page
    .getByRole('region', { name: 'Disagreements', exact: true })
    .getByRole('radiogroup', { name: FIELDS[fields[0]!] })
    .getByRole('radio', { name: 'Keep the second' })
    .click()
  await expect(page.getByText('Settled on').first()).toBeVisible()

  // 4. Open voting.
  await move(page, topic.id, 'Open voting')

  // 5. Vote.
  await page.goto(`/app/#/topics/${topic.id}/votes`)
  await screen(page, 'votes').getByRole('radio', { name: 'For' }).check()
  await expect(screen(page, 'votes').getByText('You voted for.')).toBeVisible()

  // 6. Open a thread, resolve it, and sign off.
  await page.goto(`/app/#/topics/${topic.id}/discussion`)
  await expect(screen(page, 'discussion')).toBeVisible()
  // A topic with no thread offers to open one.
  await page.getByRole('button', { name: 'Open a thread' }).click()
  await page.getByLabel('About', { exact: true }).fill('The follow-up window')
  await page.getByLabel('First comment').fill('Is six months long enough?')
  await page.getByRole('button', { name: 'Open the thread' }).click()
  const thread = page.locator('[data-thread]').first()
  await expect(thread).toContainText('Is six months long enough?')
  await thread.getByRole('button', { name: 'Resolve' }).click()
  await expect(
    page.getByRole('note').filter({ hasText: /No open thread holds/ }),
  ).toBeVisible()
  await move(page, topic.id, 'Sign off')

  // 7. Publish from the report, the motion stopped as the OS asks.
  await page.goto(`/app/#/topics/${topic.id}/report`)
  await expect(screen(page, 'report')).toBeVisible()
  await settled(page)
  const bar = page.locator('.review-desk-publish-bar')
  await bar.getByRole('button', { name: 'Publish the report' }).click()
  // The confirm has grown in whole before motion is drawn out and held: WebKit
  // can start its entrance a frame late, past `slow` and `hold`, which then
  // keep it from settling to be clicked.
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await landed(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const undo = await slow(page, ':root')
  await hold(page)
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Publish the report' })
    .click()
  const panel = page.getByRole('status').filter({
    has: page.getByRole('heading', { name: 'Published', exact: true }),
  })
  await expect(panel).toBeVisible()
  await expectFadeOnly(panel)
  await undo()
  await release(page)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await expect(panel).toBeFocused()

  // Its facts are the records'.
  const after: Stored = await stored(page)
  const papers = after.papers.filter((p) => p.topic === topic.id)
  const own = new Set(papers.map((p) => p.id))
  const values = new Set(
    after.extractions
      .filter((x) => own.has(x.paper))
      .map((x) => `${x.paper}:${x.field}`),
  ).size
  const tally = (choice: string) =>
    after.votes.filter((v) => v.topic === topic.id && v.choice === choice)
      .length
  const last = after.topics.find((t) => t.id === topic.id)!.stages.at(-1)!
  expect(last.stage).toBe('published')
  const on = new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(
    new Date(last.at),
  )
  await expect(panel.locator('p')).toHaveText(
    `Published by you on ${on} · ${papers.length} papers · ${values} values · vote ${tally('for')}–${tally('against')}–${tally('abstain')}`,
  )
})
