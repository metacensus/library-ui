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

// The first topic is in voting and its first paper's participants are read two
// ways; the fourth is signed off, held by the same kind of disagreement; the
// fifth is published.
const held = 't-1'
const signedOff = 't-4'
const published = 't-5'

const claim = /2026 Example enrolled 1,284 or 1,248 participants/
const cannot = (page: Page) =>
  page.getByRole('note').filter({ hasText: 'This report cannot be published' })
const bar = (page: Page) => page.locator('.review-desk-publish-bar')
const completion = (page: Page) =>
  page.getByRole('status').filter({
    has: page.getByRole('heading', { name: 'Published', exact: true }),
  })

/** Opens the signed-off topic's report and settles its one disagreement in
 *  the paper, so the report is ready. */
async function settle(page: Page) {
  await page.goto(`/app/#/topics/${signedOff}/report`)
  await cannot(page)
    .getByRole('link', { name: 'Participants in 2008 Example' })
    .click()
  const keep = page.getByRole('radiogroup', { name: 'Participants' })
  await keep.getByRole('radio', { name: 'Keep the first' }).click()
  await expect(
    page.getByText('Nothing holds this topic’s publishing now'),
  ).toBeVisible()
  await page.goBack()
  await expect(bar(page)).toBeVisible()
}

const card = (page: Page, text: string | RegExp) =>
  page
    .getByRole('listitem')
    .filter({ hasText: text })
    .filter({ has: page.getByRole('button', { name: 'Show in the paper' }) })
    .first()

test.describe('the report', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('says it cannot be published while a disagreement is unresolved, and names it', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${held}/report`)
    await expect(screen(page, 'report')).toBeVisible()
    await expect(
      page.getByRole('heading', { level: 1, name: 'Report' }),
    ).toBeVisible()
    const note = cannot(page)
    await expect(note).toContainText('A disagreement is unresolved')
    await expect(
      note.getByRole('link', { name: 'Participants in 2026 Example' }),
    ).toBeVisible()
    await expect(note).toContainText('1,284 or 1,248')
    await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0)
    await settled(page)
    await expectAccessible(page)
  })

  test('sets its text as Prose, to a 68ch measure', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`/app/#/topics/${held}/report`)
    const article = screen(page, 'report').locator('article.mc-prose')
    await expect(
      article.getByRole('heading', { level: 2 }).first(),
    ).toBeVisible()
    const [width, measure] = await article
      .locator('p')
      .first()
      .evaluate((el) => {
        const probe = document.createElement('div')
        probe.style.inlineSize = '68ch'
        el.append(probe)
        const measure = probe.getBoundingClientRect().width
        probe.remove()
        return [el.getBoundingClientRect().width, measure] as const
      })
    expect(width).toBeLessThanOrEqual(measure + 0.5)
  })

  test('puts a numbered note after each claim, which opens the claim and its place', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${held}/report`)
    await expect(screen(page, 'report')).toContainText(
      '2026 Example enrolled 1,284 or 1,248 participants',
    )
    await page.getByRole('button', { name: 'Note 1', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Note 1' })
    await expect(dialog).toContainText(claim)
    await expect(
      dialog.getByRole('button', { name: 'Open the paper here' }).first(),
    ).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  test('is cited in text, RIS and BibTeX', async ({ page }) => {
    await page.goto(`/app/#/topics/${held}/report`)
    await page.getByRole('button', { name: 'Cite this page' }).click()
    const ris = page.getByRole('link', { name: 'RIS' })
    const bib = page.getByRole('link', { name: 'BibTeX' })
    await expect(ris).toBeVisible()
    await expect(ris).toHaveAttribute(
      'href',
      /^data:text\/plain.*TY%20%20-%20ELEC/,
    )
    await expect(bib).toHaveAttribute('href', /^data:text\/plain.*%40misc/)
    await expect(
      page.getByText(/Genotype-guided dosing and severe toxicity: the report/),
    ).toBeVisible()
  })

  test('reached from a thread in Discussion, cites the report’s own address, which opens it', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${held}/discussion?thread=${held}-th-1`)
    await page.getByRole('link', { name: 'Read the report' }).click()
    await expect(screen(page, 'report')).toBeVisible()
    await page.getByRole('button', { name: 'Cite this page' }).click()
    const href = await page
      .getByRole('link', { name: 'RIS' })
      .getAttribute('href')
    const ris = decodeURIComponent(href!.slice(href!.indexOf(',') + 1))
    const address = /^UR {2}- (.*)$/m.exec(ris)![1]!.trim()
    expect(address.endsWith(`#/topics/${held}/report`)).toBe(true)
    expect(address).not.toContain('thread=')
    await page.goto(address)
    await expect(screen(page, 'report')).toBeVisible()
  })

  test('on a signed-off topic stays held until the disagreement is settled in the paper, then is published from its bar', async ({
    page,
  }) => {
    await settle(page)
    await expect(cannot(page)).toHaveCount(0)
    await expect(bar(page)).toContainText(
      'Every value is settled and the topic is signed off.',
    )
    await expect(screen(page, 'report')).toContainText(
      'enrolled 2,093 participants',
    )
    await settled(page)
    await expectAccessible(page)
    await bar(page).getByRole('button', { name: 'Publish the report' }).click()
    const confirm = page.getByRole('alertdialog', {
      name: /^Publish “.*”\?$/,
    })
    await expect(confirm).toContainText(
      'It is published in your name and cannot be unpublished.',
    )
    await confirm.getByRole('button', { name: 'Publish the report' }).click()
    const done = completion(page)
    await expect(done).toBeFocused()
    await expect(done.getByText(/^Published by you on /)).toBeVisible()
    await expect(bar(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0)
    await expect(
      page.getByRole('list', { name: 'Stage' }).getByRole('listitem'),
    ).toHaveCount(5)
    await expect(
      page.locator('.mc-stepper[data-complete]'),
      'the last step fills',
    ).toBeVisible()
    // Not `settled`: a Dialog closed on its done keeps `aria-busy` until it
    // opens again, and the confirm stays mounted for its exit.
    await expectAccessible(page)
    await done.getByRole('link', { name: 'Back to your work' }).click()
    await expect(screen(page, 'work')).toBeVisible()
    await page.goto(`/app/#/topics/${signedOff}/report`)
    await expect(completion(page)).toHaveCount(0)
    await expect(
      page
        .getByRole('note')
        .filter({ hasText: /^Published by Ada Example on / }),
    ).toBeVisible()
    await page.goto(`/app/#/topics/${signedOff}`)
    await expect(screen(page, 'topic')).toContainText('Published')
  })

  test('a failed publish says so in its bar, whose retry publishes', async ({
    page,
  }) => {
    await settle(page)
    await bar(page).getByRole('button', { name: 'Publish the report' }).click()
    await failNext(page)
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Publish the report' })
      .click()
    await expect(page.getByRole('alertdialog')).toHaveCount(0)
    await expect(bar(page).getByRole('alert')).toHaveText(
      'The report did not publish.',
    )
    await expect(page.locator('.mc-toast')).toHaveCount(0)
    await bar(page).getByRole('button', { name: 'Try again' }).click()
    await expect(completion(page)).toBeFocused()
  })

  test('cite this report opens the citation', async ({ page }) => {
    await settle(page)
    await bar(page).getByRole('button', { name: 'Publish the report' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Publish the report' })
      .click()
    await completion(page)
      .getByRole('button', { name: 'Cite this report' })
      .click()
    await expect(page.getByRole('link', { name: 'RIS' })).toBeVisible()
  })

  test('holds one primary button and one header action, Audit the claims, held, ready and published', async ({
    page,
  }) => {
    const primaries = () =>
      screen(page, 'report').locator('.mc-button-primary:visible').count()
    const header = () =>
      expect(page.locator('.mc-page-header').getByRole('link')).toHaveText([
        'Topics',
        /\S/,
        'Audit the claims',
      ])
    for (const topic of [held, published]) {
      await page.goto(`/app/#/topics/${topic}/report`)
      await expect(screen(page, 'report')).toBeVisible()
      await header()
      expect(await primaries()).toBeLessThanOrEqual(1)
    }
    await settle(page)
    await header()
    expect(await primaries(), 'ready: the bar’s Publish alone').toBe(1)
    await bar(page).getByRole('button', { name: 'Publish the report' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Publish the report' })
      .click()
    await expect(completion(page)).toBeFocused()
    expect(await primaries(), 'published: Back to your work alone').toBe(1)
  })

  test('a topic not yet signed off says it is not ready', async ({ page }) => {
    await page.goto('/app/#/topics/t-6/report')
    await expect(
      page.getByRole('note').filter({
        hasText: 'The report can be published once the topic is signed off',
      }),
    ).toBeVisible()
    await expect(bar(page)).toHaveCount(0)
    await settled(page)
    await expectAccessible(page)
  })

  test('a published report says who published it', async ({ page }) => {
    await page.goto(`/app/#/topics/${published}/report`)
    await expect(
      page.getByRole('note').filter({ hasText: /^Published by .* on / }),
    ).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  for (const route of ['report', 'audit']) {
    test(`an unknown topic's ${route} is not found`, async ({ page }) => {
      await page.goto(`/app/#/topics/t-999/${route}`)
      await expect(screen(page, 'missing')).toBeVisible()
    })
  }
})

test.describe('the audit', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('sets each claim against its places in the paper', async ({ page }) => {
    await page.goto(`/app/#/topics/${held}/audit`)
    await expect(screen(page, 'audit')).toBeVisible()
    await expect(card(page, claim)).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  test('shows a claim in the paper beside the cards', async ({ page }) => {
    await page.goto(`/app/#/topics/${held}/audit`)
    const opener = card(page, claim).getByRole('button', {
      name: 'Show in the paper',
    })
    await opener.click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(opener).toHaveAttribute('aria-current', 'true')
    await expect(
      page.locator('[aria-live="polite"]').filter({ hasText: claim }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: claim }).first(),
    ).toBeVisible()
  })

  test('marks its claim whichever paper file answers first', async ({
    page,
  }) => {
    await page.route('**/evidence/evidence-paper.json', async (route) => {
      await new Promise((done) => setTimeout(done, 1000))
      await route.continue()
    })
    await page.goto(`/app/#/topics/${held}/audit`)
    await expect(page.getByRole('button', { name: claim })).toBeVisible()
  })

  test('cites every read while a disagreement is open, and only the kept one once it is settled', async ({
    page,
  }) => {
    await page.goto('/app/#/topics/t-2/report')
    const link = cannot(page).getByRole('link').first()
    await expect(link).toHaveAttribute('href', /\/papers\/pa-5$/)
    await link.click()
    const paper = page.url().split('#')[1]!
    const form = page.getByRole('region', { name: 'Extract a value' })
    await form
      .getByRole('radio', {
        name: 'Participants with the outcome',
        exact: true,
      })
      .check()
    await form.getByLabel('Value').fill('800')
    await form.getByLabel('Page (optional)').fill('3')
    await form.getByRole('button', { name: 'Record value' }).click()
    await expect(form.getByRole('button', { name: 'Recorded' })).toBeVisible()

    const events = card(page, 'with the outcome')
    await page.goto('/app/#/topics/t-2/audit')
    await expect(events.getByText('Page 1 only')).toBeVisible()
    await expect(events.getByText('Page 3 only')).toBeVisible()

    await page.goto(`/app/#${paper}`)
    await page
      .getByRole('radiogroup', { name: 'Participants with the outcome' })
      .getByRole('radio', { name: 'Keep the first' })
      .click()
    await expect(page.getByText('Settled on', { exact: true })).toBeVisible()
    await page.goto('/app/#/topics/t-2/audit')
    await expect(events.getByText('Page 1 only')).toBeVisible()
    await expect(events.getByText('Page 3 only')).toHaveCount(0)
  })

  test.describe('at 375px', () => {
    test.use({ viewport: { width: 375, height: 812 } })

    test('opens the paper in a Drawer with no axe violation, whose close returns focus to the card', async ({
      page,
    }) => {
      await page.goto(`/app/#/topics/${held}/audit`)
      const opener = card(page, claim).getByRole('button', {
        name: 'Show in the paper',
      })
      await opener.click()
      // Off the PDF toolbar, so Escape closes the Drawer, not a Zoom tooltip.
      await page.mouse.move(0, 0)
      const drawer = page.getByRole('dialog', { name: 'The paper' })
      await expect(drawer).toBeVisible()
      await expect(drawer).toContainText(claim)
      await settled(page)
      await expectAccessible(page)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
      await expect(opener).toBeFocused()
    })
  })
})

test.describe('when the server fails once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 1 }))

  test('the report shows the error state, whose retry loads it', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${held}/report`)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('This screen did not load')
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(cannot(page)).toBeVisible()
  })
})
