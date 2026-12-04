import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

test.describe('Survey desk’s history', () => {
  test.use({
    baseURL: `http://localhost:${Number(process.env.HARNESS_PORT ?? 5919) + 2}`,
  })

  const history = (page: Page) =>
    page.getByRole('region', { name: 'History', exact: true })
  /** The Attribution beside one answer. */
  const where = (page: Page, answer: string) =>
    history(page)
      .locator('.mc-attribution')
      .filter({
        has: page.getByRole('list', { name: `Where ${answer} came from` }),
      })
  const thread = (page: Page, id: string) => page.locator(`[id="${id}"]`)

  test.beforeEach(async ({ page }) => {
    await page.goto('/apps/survey-desk/#/surveys/s-1')
    await expect(
      page.getByRole('heading', { level: 2, name: 'History', exact: true }),
    ).toBeVisible()
  })

  test('reads History, and shows each answer’s Attribution, the Timeline and the threads', async ({
    page,
  }) => {
    await expect(
      page.getByRole('heading', { name: 'Discussion' }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible()
    await expect(history(page).locator('.mc-attribution')).toHaveCount(3)
    await expect(
      history(page).getByRole('list', { name: /^What happened to / }),
    ).toBeVisible()
    await expect(history(page).locator('.mc-comment-thread')).toHaveCount(2)
  })

  test('says a person changed a tool’s value, and says a check came before a change, in words', async ({
    page,
  }) => {
    const changed = where(page, 'Responses')
    await expect(changed).toContainText('extractor v3')
    await expect(changed).toContainText('tool')
    await expect(changed).toContainText("A person changed a tool's value")
    await expect(changed).not.toContainText('Checked before the last change')

    const stale = where(page, 'National response rate')
    await expect(stale).toContainText('Checked before the last change')
    await expect(stale).not.toContainText("A person changed a tool's value")

    const plain = where(page, 'Licence')
    await expect(plain).not.toContainText('Checked before the last change')
    await expect(plain).not.toContainText("A person changed a tool's value")
  })

  for (const id of ['s-1-note', 's-1-licence']) {
    test(`an event linking to ${id}'s thread outlines it, and keeps the screen`, async ({
      page,
    }) => {
      const target = thread(page, id)
      await expect(target).not.toHaveCSS('outline-style', 'solid')
      await history(page)
        .getByRole('list', { name: /^What happened to / })
        .getByRole('link', { name: /^Read the thread on the / })
        .and(page.locator(`[href="#${id}"]`))
        .first()
        .click()
      await expect(page).toHaveURL(new RegExp(`#${id}$`))
      await expect(target).toHaveCSS('outline-style', 'solid')
      await expect(target).toHaveCSS('outline-width', '2px')
      await expect(
        page.getByRole('heading', { level: 2, name: 'History', exact: true }),
      ).toBeVisible()
      // The cited page is the survey, not the thread's anchor.
      await page.getByRole('button', { name: 'Cite this page' }).click()
      const ris = decodeURIComponent(
        (await page
          .getByRole('link', { name: 'Download RIS' })
          .getAttribute('href'))!,
      )
      const cited = /^UR {2}- (.+)$/m.exec(ris)![1]!
      expect(cited).toMatch(/#\/surveys\/s-1$/)
      await page.goto(cited)
      await expect(
        page.getByRole('heading', { level: 2, name: 'History', exact: true }),
      ).toBeVisible()
    })
  }

  test('holds the sign-off while a thread is open, says why beside its button, and frees it once every thread is resolved', async ({
    page,
  }) => {
    const signOff = page.getByRole('button', { name: 'Sign off this survey' })
    const why = page.locator('.app-signoff-why')
    await expect(signOff).toBeDisabled()
    await expect(why).toHaveText(
      'Held: the thread on the note is still open. Resolve it to sign off.',
    )
    await expect(signOff).toHaveAccessibleDescription(await why.innerText())

    await thread(page, 's-1-note')
      .getByRole('button', { name: 'Resolve' })
      .click()
    await expect(signOff).toBeEnabled()
    await expect(why).toHaveText(
      'Every thread is resolved, so the survey can be signed off.',
    )
    await signOff.click()
    await expect(page.getByText('Signed off by Alex Sample 1')).toBeVisible()
  })

  test('axe finds no violation in light and dark', async ({ page }) => {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await thread(page, 's-1-licence').locator('summary').click()
      const { violations } = await new AxeBuilder({ page })
        .include('#survey-history')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
  })
})
