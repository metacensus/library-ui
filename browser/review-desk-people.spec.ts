import { expect, test, type Page } from '@playwright/test'
import { landed } from './rules/motion'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  type Records,
  records,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

const contributors = (page: Page) =>
  page.getByRole('list', { name: 'Contributors' })
const invite = (page: Page) =>
  page.getByRole('dialog', { name: 'Invite a contributor' })
const openInvite = (page: Page) =>
  page.getByRole('button', { name: 'Invite a person' }).click()
const expectListed = (page: Page, count: number) =>
  expect(contributors(page).getByRole('heading')).toHaveCount(count)
/** The topics a person works on: those they lead or extract in. */
const worksOn = (db: Records, person: string) =>
  db.topics.filter(
    (t) =>
      t.lead === person ||
      db.extractions.some(
        (x) =>
          x.by === person &&
          db.papers.find((p) => p.id === x.paper)!.topic === t.id,
      ),
  )

/** The invite's alerts that say something: FormActions keeps its alert
 *  region in the page, empty until a submit fails. */
const said = (page: Page) =>
  invite(page).getByRole('alert').filter({ hasText: /\S/ })

test.describe('when the server answers at once', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('People shows each contributor with their work linked, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    const { people } = await records(page)
    await page.goto('/app/#/people')
    await expect(
      contributors(page).getByRole('heading', { name: 'Ada Example' }),
    ).toBeVisible()
    await expectListed(page, people.length)
    await settled(page)
    await expectAccessible(page)
  })

  test('a person on more topics than it lists shows the rest in place, and a topic’s link previews what they do there', async ({
    page,
  }) => {
    const db = await records(page)
    const busy = db.people.find(
      (p) => p.role === 'Extractor' && worksOn(db, p.id).length > 3,
    )!
    expect(busy, 'the seed has someone on more than three topics').toBeDefined()
    const all = worksOn(db, busy.id).length
    await page.goto('/app/#/people')
    const work = page.getByRole('list', { name: `${busy.name}’s work` })
    await expect(work.getByRole('link')).toHaveCount(3)
    await work.getByText(`Show ${all - 3} more topics`).click()
    await expect(work.getByRole('link')).toHaveCount(all)

    const lead = db.people.find((p) => p.id === db.topics[0]!.lead)!
    await page
      .getByRole('list', { name: `${lead.name}’s work` })
      .getByRole('link')
      .first()
      .focus()
    const preview = page.locator('.mc-entity-ref-preview')
    await expect(preview).toContainText('Leads this topic.')
    await work.getByRole('link').first().focus()
    await expect(preview).toContainText('Extracts here.')
  })

  test('a person invited to a topic they extract in is shown extracting there', async ({
    page,
  }) => {
    const db = await records(page)
    const person = db.people.find(
      (p) => p.role === 'Extractor' && worksOn(db, p.id).length > 0,
    )!
    const topic = worksOn(db, person.id)[0]!
    await page.evaluate(
      ({ person, topic }) => {
        const key = 'review-desk:records:v4'
        const db = JSON.parse(sessionStorage.getItem(key)!)
        db.people.find((p: { id: string }) => p.id === person).topics = [topic]
        sessionStorage.setItem(key, JSON.stringify(db))
      },
      { person: person.id, topic: topic.id },
    )
    await page.goto('/app/#/people')
    await page.reload()
    await page
      .getByRole('list', { name: `${person.name}’s work` })
      .getByRole('link', { name: new RegExp(topic.title) })
      .focus()
    await expect(page.locator('.mc-entity-ref-preview')).toContainText(
      'Extracts here.',
    )
  })

  test('a contributor’s topic is a link to it', async ({ page }) => {
    await page.goto('/app/#/people')
    const work = page.getByRole('list', { name: 'Bram Sample’s work' })
    // Pressed inside its words: the link's first box is its 1px hidden kind,
    // which sits on the line above them.
    await work
      .getByRole('link', { name: /^Topic: Genotype-guided/ })
      .click({ position: { x: 8, y: 8 } })
    await expect(screen(page, 'overview')).toBeVisible()
    await expect(page).toHaveURL(/#\/topics\/t-1$/)
  })

  test('Invite opens a form whose errors name what to fix, with no axe violation in light and dark and no sideways scroll at 375px', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await openInvite(page)
    await expect(invite(page)).toBeVisible()
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(invite(page).getByText('Enter their name.')).toBeVisible()
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris')
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(invite(page).getByLabel('Email')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expect(invite(page).getByText(/Enter an email address/)).toBeVisible()
    await expectAccessible(page)
  })

  test('an invite field is checked when it is left, not while it is typed into, and clears once fixed', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await openInvite(page)
    const email = invite(page).getByLabel('Email')
    const error = invite(page).getByText(/Enter an email address/)
    await email.pressSequentially('iris')
    await expect(email).not.toHaveAttribute('aria-invalid', 'true')
    await email.press('Tab')
    await expect(error).toBeVisible()
    await email.pressSequentially('@example.org')
    await expect(error).toHaveCount(0)
  })

  test('a valid invite field being edited is not checked mid-word, only once it is left', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await openInvite(page)
    const email = invite(page).getByLabel('Email')
    await email.fill('iris@example.org')
    await email.press('Tab')
    await expect(email).not.toHaveAttribute('aria-invalid', 'true')
    await email.focus()
    await email.press('End')
    for (let i = 0; i < 'example.org'.length; i++)
      await email.press('Backspace')
    await expect(email).toHaveValue('iris@')
    await expect(email).not.toHaveAttribute('aria-invalid', 'true')
    await email.press('Tab')
    await expect(email).toHaveAttribute('aria-invalid', 'true')
  })

  test('each invite label sits closer to its own field than to the one above', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await openInvite(page)
    // The dialog grows in; measure it at rest.
    await landed(page)
    const label = async (name: string) =>
      (await invite(page).getByText(name, { exact: true }).boundingBox())!
    const control = async (name: string) =>
      (await invite(page).getByLabel(name, { exact: true }).boundingBox())!
    const nameField = await control('Name')
    const emailLabel = await label('Email')
    const emailField = await control('Email')
    const between = emailLabel.y - (nameField.y + nameField.height)
    const within = emailField.y - (emailLabel.y + emailLabel.height)
    expect(between, 'Fields sit a gap between apart').toBeCloseTo(24, 0)
    expect(within).toBeLessThan(between)
  })

  test('an invited person joins the list, and a reload keeps them', async ({
    page,
  }) => {
    const { people } = await records(page)
    await page.goto('/app/#/people')
    const opener = page.getByRole('button', { name: 'Invite a person' })
    // By key: a click does not focus a button in WebKit.
    await opener.focus()
    await page.keyboard.press('Enter')
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    await invite(page)
      .getByRole('group', { name: 'Role' })
      .getByRole('radio', { name: /^Statistician/ })
      .check()
    await invite(page)
      .getByRole('group', { name: 'Work' })
      .getByRole('radio', { name: /^Both/ })
      .check()
    await invite(page).getByText('Add a bio').click()
    await invite(page).getByLabel('Bio (optional)').fill('Counts carefully.')
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(invite(page)).toBeHidden()
    await expect(opener).toBeFocused()
    await expect(page.locator('.mc-toast')).toContainText(
      'Invite sent to iris@example.org',
    )
    const iris = contributors(page).getByRole('heading', {
      name: 'Iris Specimen',
    })
    await expect(iris).toBeVisible()
    await expect(
      contributors(page).locator('li.review-desk-invited'),
      'only the invited card arrives',
    ).toHaveCount(1)
    await expect(
      contributors(page).locator('li.review-desk-invited'),
    ).toContainText('Statistician')
    await expectListed(page, people.length + 1)
    await page.reload()
    await expect(iris).toBeVisible()
    await expectListed(page, people.length + 1)
    await opener.click()
    await expect(invite(page).getByLabel('Name')).toHaveValue('')
  })

  test('an invited person’s topics are picked by typing, as removable Chips that join their work', async ({
    page,
  }) => {
    const { topics } = await records(page)
    await page.goto('/app/#/people')
    await openInvite(page)
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    const picker = invite(page).getByRole('combobox', {
      name: 'Topics (optional)',
    })
    for (const topic of topics.slice(0, 3)) {
      await picker.pressSequentially(topic.title.slice(0, 12))
      await page.getByRole('option', { name: topic.title }).click()
      await expect(picker).toHaveValue('')
      await expect(picker).toBeFocused()
      await expect(
        page.getByRole('listbox'),
        'the pick closes the list',
      ).toHaveCount(0)
    }
    await picker.press('ArrowDown')
    await expect(
      page.getByRole('option', { name: topics[0]!.title }),
      'the list offers only the topics not chosen',
    ).toHaveCount(0)
    await expect(page.getByRole('option').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(invite(page)).toBeVisible()
    const remove = invite(page).getByRole('button', { name: /^Remove topic/ })
    await expect(remove).toHaveCount(3)
    await invite(page)
      .getByRole('button', { name: `Remove topic ${topics[0]!.title}` })
      .press('Enter')
    await expect(remove).toHaveCount(2)
    await expect(picker, 'a chip’s remove returns to the picker').toBeFocused()
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(invite(page)).toBeHidden()
    const work = page.getByRole('list', { name: 'Iris Specimen’s work' })
    await expect(work.getByRole('link')).toHaveText([
      new RegExp(topics[1]!.title),
      new RegExp(topics[2]!.title),
    ])
  })

  test('the invite groups its fields, shows the options of each choice, and keeps the bio folded until asked', async ({
    page,
  }) => {
    await page.goto('/app/#/people')
    await openInvite(page)
    for (const legend of ['Who', 'Their part', 'About them'])
      await expect(
        invite(page).getByRole('group', { name: legend }),
      ).toBeVisible()
    await expect(
      invite(page).getByRole('group', { name: 'Role' }).getByRole('radio'),
    ).toHaveCount(4)
    await expect(
      invite(page)
        .getByRole('group', { name: 'Role' })
        .getByRole('radio', { name: /^Extractor/ }),
    ).toBeChecked()
    await expect(invite(page).getByLabel('Bio (optional)')).toBeHidden()
    await expect(
      invite(page).getByRole('button', { name: 'Cancel' }),
    ).toBeVisible()
    await invite(page).getByRole('button', { name: 'Cancel' }).click()
    await expect(invite(page)).toBeHidden()
  })

  test('inviting an email already on the list says so and adds no one', async ({
    page,
  }) => {
    const { people } = await records(page)
    await page.goto('/app/#/people')
    await openInvite(page)
    await invite(page).getByLabel('Name').fill('Another Ada')
    await invite(page).getByLabel('Email').fill('ada@example.org')
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(said(page)).toHaveText('ada@example.org is already invited.')
    // A fresh form, so the alert below comes from this submit alone.
    await invite(page).getByRole('button', { name: 'Close' }).click()
    await openInvite(page)
    await expect(said(page)).toHaveCount(0)
    await invite(page).getByLabel('Name').fill('Another Ada')
    await invite(page).getByLabel('Email').fill(' Ada@Example.org ')
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(said(page)).toHaveText('ada@example.org is already invited.')
    await invite(page).getByRole('button', { name: 'Close' }).click()
    await expectListed(page, people.length)
  })

  test('an invite that fails says so and keeps the form', async ({ page }) => {
    const { people } = await records(page)
    await page.goto('/app/#/people')
    await expectListed(page, people.length)
    await settled(page)
    await openInvite(page)
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    await failNext(page)
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(said(page)).toBeVisible()
    await expect(invite(page).getByLabel('Name')).toHaveValue('Iris Specimen')
    await expect(invite(page).getByLabel('Email')).toHaveValue(
      'iris@example.org',
    )
    await invite(page).getByRole('button', { name: 'Close' }).click()
    await expectListed(page, people.length)
  })

  test('an invite in flight keeps its dialog open against Escape', async ({
    page,
  }) => {
    const { people } = await records(page)
    await page.goto('/app/#/people')
    await expectListed(page, people.length)
    await settled(page)
    await openInvite(page)
    await invite(page).getByLabel('Name').fill('Iris Specimen')
    await invite(page).getByLabel('Email').fill('iris@example.org')
    // The people are in; now the server turns slow, so the write waits.
    await page.evaluate(() =>
      sessionStorage.setItem(
        'review-desk:server',
        JSON.stringify({ latency: 60_000, failures: 0 }),
      ),
    )
    await invite(page).getByRole('button', { name: 'Send invite' }).click()
    await expect(
      invite(page).getByRole('button', { name: 'Sending invite' }),
    ).toBeDisabled()
    await page.keyboard.press('Escape')
    await expect(invite(page)).toBeVisible()
    await expect(invite(page).getByLabel('Name')).toHaveValue('Iris Specimen')
  })
})

test.describe('while the server is slow', () => {
  test.beforeEach(({ page }) =>
    answering(page, { latency: 60_000, failures: 0 }),
  )

  test('People holds on the loading state', async ({ page }) => {
    await page.goto('/app/#/people')
    await expect(
      page.getByRole('status').filter({ hasText: 'Loading' }),
    ).toBeVisible()
    await expect(contributors(page)).toHaveCount(0)
  })
})
