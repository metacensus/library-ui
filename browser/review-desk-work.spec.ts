import { expect, test, type Page } from '@playwright/test'
import { expectFadeOnly } from './rules/motion'
import {
  answering,
  baseURL,
  expectAccessible,
  type Records,
  records,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

const steps = (page: Page) =>
  screen(page, 'work').getByRole('list').last().getByRole('listitem')
const rail = (page: Page) => page.getByRole('navigation', { name: 'Sections' })
const stages = (page: Page) =>
  page.getByRole('navigation', { name: 'Topics by stage' })
/** What each step waiting on the person signed in is labelled, read from
 *  the records afresh, in the order the desk lists them. */
function waiting(db: Records): RegExp[] {
  const me = db.me
  const stage = (t: Records['topics'][number]) => t.stages.at(-1)!.stage
  const papers = (t: { id: string }) =>
    db.papers.filter((p) => p.topic === t.id)
  const disagreements = (t: { id: string }) =>
    db.disagreements.filter(
      (d) => !d.resolved && papers(t).some((p) => p.id === d.paper),
    )
  const threads = (t: { id: string }) =>
    db.threads.filter((th) => th.topic === t.id && !th.resolved)
  const fields = (t: { id: string }) =>
    db.protocols
      .filter((p) => p.topic === t.id)
      .sort((a, b) => b.version - a.version)[0]!.fields
  const person = db.people.find((p) => p.id === me)!
  const led = db.topics.filter((t) => t.lead === me)
  return [
    ...led.filter((t) => disagreements(t).length).map(() => /^Settle \d/),
    ...db.topics
      .filter((t) =>
        threads(t).some(
          (th) => t.lead === me || th.comments.some((c) => c.by === me),
        ),
      )
      .map(() => /^Resolve \d/),
    ...db.topics
      .filter(
        (t) =>
          stage(t) === 'voting' &&
          !db.votes.some((v) => v.topic === t.id && v.by === me),
      )
      .map(() => /^Vote on the motion$/),
    ...db.topics
      .filter(
        (t) =>
          stage(t) === 'extracting' &&
          t.lead !== me &&
          (person.topics?.includes(t.id) ||
            db.extractions.some(
              (x) => x.by === me && papers(t).some((p) => p.id === x.paper),
            )) &&
          papers(t).some((p) =>
            fields(t).some(
              (f) =>
                !db.extractions.some(
                  (x) => x.paper === p.id && x.field === f && x.by === me,
                ),
            ),
          ),
      )
      .map(() => /^Extract from \d/),
    ...led
      .filter(
        (t) =>
          ['scoping', 'extracting'].includes(stage(t)) ||
          (stage(t) === 'voting' && !threads(t).length) ||
          (stage(t) === 'signed-off' && !disagreements(t).length),
      )
      .map(
        () => /^(Start extracting|Open voting|Sign off|Review and publish)$/,
      ),
  ]
}

test.describe('when the server answers at once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('Your work lists each step waiting on the person, holding others first, each by its verb', async ({
    page,
  }) => {
    const expected = waiting(await records(page))
    await page.goto('/app/#/work')
    await expect(steps(page)).toHaveCount(expected.length)
    await expect(screen(page, 'work')).toContainText(
      `${expected.length} steps wait on you.`,
    )
    await expect(steps(page).getByRole('link')).toHaveText(expected)
    await settled(page)
    await expectAccessible(page)
  })

  test('the rail counts the steps, and the count follows a step taken', async ({
    page,
  }) => {
    const count = waiting(await records(page)).length
    await page.goto('/app/#/work')
    const work = rail(page).getByRole('link', { name: /^Your work/ })
    await expect(work).toContainText(String(count))
    await expect(work).toHaveAccessibleName(
      new RegExp(`^Your work\\W+${count} next steps$`),
    )
    // Voting is a step; casting the vote takes it.
    await steps(page)
      .getByRole('link', { name: 'Vote on the motion' })
      .first()
      .click()
    await expect(screen(page, 'votes')).toBeVisible()
    await screen(page, 'votes').getByRole('radio', { name: 'For' }).check()
    await expect(page.getByText('You voted for.')).toBeVisible()
    await expect(work).toContainText(String(count - 1))
  })

  test('the stages strip counts the topics at each, each a link to them', async ({
    page,
  }) => {
    const { topics } = await records(page)
    await page.goto('/app/#/work')
    const voting = topics.filter((t) => t.stages.at(-1)!.stage === 'voting')
    const link = stages(page).getByRole('link', { name: /^Voting/ })
    await expect(link).toContainText(String(voting.length))
    await link.click()
    await expect(screen(page, 'topics')).toBeVisible()
    await expect(page).toHaveURL(/stage=/)
    await expect(
      page
        .getByRole('grid', { name: 'Topics' })
        .getByRole('row')
        .filter({
          has: page.getByRole('rowheader'),
        }),
    ).toHaveCount(voting.length)
  })

  test('only the first step is the primary button', async ({ page }) => {
    await page.goto('/app/#/work')
    await expect(steps(page).first()).toBeVisible()
    await expect(
      page.getByRole('main').locator('.mc-button-primary'),
    ).toHaveCount(1)
    await expect(steps(page).first().locator('.mc-button-primary')).toHaveCount(
      1,
    )
  })

  test('the steps arrive in turn, a fade alone under reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    // Held as `hold` holds, and drawn out as `slow` draws out, from the new
    // document's start, since the visit replaces the page they would sit in.
    await page.addInitScript(() => {
      const drawn = new CSSStyleSheet()
      drawn.replaceSync(
        ':root { --mc-duration-enter: 10s !important; --mc-duration-exit: 10s !important }',
      )
      document.adoptedStyleSheets = [drawn]
      for (const type of ['animationstart', 'transitionrun'])
        document.addEventListener(
          type,
          (event) => {
            for (const animation of (event.target as Element).getAnimations())
              animation.pause()
          },
          true,
        )
    })
    await page.goto('/app/#/work')
    await expect(steps(page).first()).toBeAttached()
    await expectFadeOnly(screen(page, 'work').locator('.mc-stagger'))
  })

  test('with nothing waiting, Your work says so and offers the topics', async ({
    page,
  }) => {
    await records(page)
    // A person who leads nothing, votes on nothing and extracts nowhere.
    await page.evaluate(() => {
      const key = Object.keys(sessionStorage).find((k) =>
        k.startsWith('review-desk:records:'),
      )!
      const records = JSON.parse(sessionStorage.getItem(key)!)
      records.people.push({
        id: 'pe-new',
        name: 'Nova Example',
        role: 'Statistician',
        flavor: 'both',
        email: 'nova@example.org',
        bio: 'Invented.',
      })
      records.me = 'pe-new'
      records.votes.push(
        ...records.topics.map((t: { id: string }) => ({
          topic: t.id,
          by: 'pe-new',
          at: '2026-12-01T09:00:00.000Z',
          choice: 'abstain',
        })),
      )
      sessionStorage.setItem(key, JSON.stringify(records))
    })
    await page.goto('/app/#/work')
    await page.reload()
    await expect(screen(page, 'work')).toContainText(
      'Nothing needs you right now',
    )
    await page.getByRole('link', { name: 'Browse topics' }).click()
    await expect(screen(page, 'topics')).toBeVisible()
  })
})

test.describe('while the server is slow', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 1500, failures: 0 }))

  test('Your work loads into a skeleton of its screen, its title bar where the heading lands', async ({
    page,
  }) => {
    await page.goto('/app/#/work')
    const bar = screen(page, 'pending').locator('[data-skeleton="title"]')
    await expect(bar).toBeVisible()
    const skeleton = (await bar.boundingBox())!
    const heading = page.getByRole('heading', { name: 'Your work', level: 1 })
    await expect(heading).toBeVisible()
    const loaded = (await heading.boundingBox())!
    expect(Math.abs(skeleton.y - loaded.y)).toBeLessThanOrEqual(4)
    expect(Math.abs(skeleton.height - loaded.height)).toBeLessThanOrEqual(4)
  })
})
