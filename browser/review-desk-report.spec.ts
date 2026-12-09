import { expect, test, type Page } from '@playwright/test'
import {
  answering,
  baseURL,
  expectAccessible,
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

const claim = /Example et al\. 2026 enrolled 1,284 or 1,248 participants/
const cannot = (page: Page) =>
  page.getByRole('note').filter({ hasText: 'This report cannot be published' })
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
      note.getByRole('link', { name: 'Participants in Example et al. 2026' }),
    ).toBeVisible()
    await expect(note).toContainText('1,284 or 1,248')
    await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0)
    await settled(page)
    await expectAccessible(page)
  })

  test('puts a numbered note after each claim, which opens the claim and its place', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${held}/report`)
    await expect(screen(page, 'report')).toContainText(
      'Example et al. 2026 enrolled 1,284 or 1,248 participants',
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
    const ris = page.getByRole('link', { name: 'Download RIS' })
    const bib = page.getByRole('link', { name: 'Download BibTeX' })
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

  test('on a signed-off topic stays held until the disagreement is settled, then publishes', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${signedOff}/report`)
    await expect(cannot(page)).toBeVisible()
    await page.evaluate(() => {
      const records = JSON.parse(
        sessionStorage.getItem('review-desk:records:v2')!,
      )
      for (const d of records.disagreements) {
        d.resolved ??= {
          by: records.me,
          at: '2026-11-01T09:00:00.000Z',
          value: '1',
        }
      }
      sessionStorage.setItem('review-desk:records:v2', JSON.stringify(records))
    })
    await page.reload()
    await expect(cannot(page)).toHaveCount(0)
    await expect(page.getByText('Ready to publish')).toBeVisible()
    await settled(page)
    await expectAccessible(page)
    await page.getByRole('button', { name: 'Publish the report' }).click()
    await expect(
      page.getByRole('note').filter({ hasText: 'Published' }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: /^Publish/ })).toHaveCount(0)
    await page.goto(`/app/#/topics/${signedOff}`)
    await expect(screen(page, 'topic')).toContainText('Published')
  })

  test('a topic not yet signed off says it is not ready', async ({ page }) => {
    await page.goto('/app/#/topics/t-6/report')
    await expect(page.getByText('Not ready to publish')).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  test('a published report says who published it', async ({ page }) => {
    await page.goto(`/app/#/topics/${published}/report`)
    await expect(
      page.getByRole('note').filter({ hasText: 'published this report on' }),
    ).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  test('an unknown topic is not found', async ({ page }) => {
    await page.goto('/app/#/topics/t-999/report')
    await expect(screen(page, 'missing')).toBeVisible()
  })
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
    await card(page, claim)
      .getByRole('button', { name: 'Show in the paper' })
      .click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText(claim).first()).toBeVisible()
    await expect(
      page.getByRole('button', { name: claim }).first(),
    ).toBeVisible()
  })

  test.describe('at 375px', () => {
    test.use({ viewport: { width: 375, height: 812 } })

    test('opens the paper in a Drawer, whose close returns focus to the card', async ({
      page,
    }) => {
      await page.goto(`/app/#/topics/${held}/audit`)
      const opener = card(page, claim).getByRole('button', {
        name: 'Show in the paper',
      })
      await opener.click()
      const drawer = page.getByRole('dialog', { name: 'The paper' })
      await expect(drawer).toBeVisible()
      await expect(drawer).toContainText(claim)
      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
      await expect(opener).toBeFocused()
    })

    test('has no axe violation with the Drawer open', async ({ page }) => {
      await page.goto(`/app/#/topics/${held}/audit`)
      await card(page, claim)
        .getByRole('button', { name: 'Show in the paper' })
        .click()
      await expect(
        page.getByRole('dialog', { name: 'The paper' }),
      ).toBeVisible()
      await expectAccessible(page)
    })
  })

  test('an unknown topic is not found', async ({ page }) => {
    await page.goto('/app/#/topics/t-999/audit')
    await expect(screen(page, 'missing')).toBeVisible()
  })
})

test.describe('when the server fails once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 1 }))

  test('the report shows the error state, whose retry loads it', async ({
    page,
  }) => {
    await page.goto(`/app/#/topics/${held}/report`)
    const alert = page.getByRole('alert')
    await expect(alert).toContainText('This screen did not load.')
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(cannot(page)).toBeVisible()
  })
})
