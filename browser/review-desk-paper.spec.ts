import { expect, test, type Locator, type Page } from '@playwright/test'
import { faded } from './rules/fade'
import { labelledByGuard } from './rules/labelled-by'
import { expectFadeOnly, STOPS } from './rules/motion'
import {
  answering,
  baseURL,
  expectAccessible,
  failNext,
  records,
  type Records,
  screen,
  settled,
} from './review-desk'

test.use({ baseURL })

/** The address of a paper that `wanted` picks from the records. */
async function paperWhere(
  page: Page,
  wanted: (db: Records, paper: Records['papers'][number]) => boolean,
) {
  const db = await records(page)
  const paper = db.papers.find((p) => wanted(db, p))!
  expect(paper, 'the seed has such a paper').toBeDefined()
  return `/app/#/topics/${paper.topic}/papers/${paper.id}`
}

const stageOf = (db: Records, topic: string) =>
  db.topics.find((t) => t.id === topic)!.stages.at(-1)!.stage

const hasOpen = (db: Records, paper: string) =>
  db.disagreements.some((d) => d.paper === paper && !d.resolved)

const inStage =
  (stage: string) => (db: Records, paper: Records['papers'][number]) =>
    stageOf(db, paper.topic) === stage &&
    Boolean(paper.file) &&
    hasOpen(db, paper.id)

/** What `locator` says, as a screen reader reads it: its hidden copies
 *  left out, so an Odometer is read once. */
const said = (locator: Locator) =>
  locator.evaluate((el) => {
    const copy = el.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
    return copy.textContent!.replace(/\s+/g, ' ').trim()
  })

/** A field's option in the extract form. */
const field = (form: Locator, name: string) =>
  form
    .getByRole('group', { name: 'Field' })
    .getByRole('radio', { name, exact: true })

const finder = (page: Page) =>
  page.getByRole('searchbox', { name: 'Find in this paper' })
const section = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true })

test.describe('the paper screen', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a paper shows its PDF with find beside what was read from it, and its places say where they land', async ({
    page,
  }) => {
    await page.goto(
      await paperWhere(
        page,
        (_, p) => p.file === '/evidence/evidence-paper.pdf',
      ),
    )
    await expect(screen(page, 'paper')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Extraction' })).toBeVisible()
    await expect(page.getByRole('region', { name: 'The paper' })).toBeVisible()

    // The reader has loaded when find has text to search.
    await finder(page).fill('capecitabine')
    await expect(page.getByText(/^1 of \d+$/)).toBeVisible()
    await finder(page).clear()

    const participants = section(page, 'Values read').getByRole('group', {
      name: 'Participants',
      exact: true,
    })
    await expect(participants.getByText('Exact').first()).toBeVisible()
    await participants.getByRole('button', { name: '1,284' }).click()
    const excerpt = page.getByRole('figure')
    await expect(excerpt).toContainText(
      '1,284 patients treated with capecitabine or 5-FU',
    )
    await expect(excerpt).toContainText('Exact')
    // The other reader's value cites the same place.
    await expect(page.getByText('Also cited by')).toBeVisible()
    await expect(page.getByText(/Participants \(\w+\): 1,248/)).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  test('a value’s badge in the list agrees with the pane’s Excerpt once it is opened', async ({
    page,
  }) => {
    await page.goto(
      await paperWhere(
        page,
        (_, p) => p.file === '/evidence/evidence-paper.pdf',
      ),
    )
    const values = section(page, 'Values read')
    for (const [field, value, declared, landed] of [
      ['Participants', '1,284', 'Exact', 'Exact'],
      ['Odds ratio', '2.9', 'Exact', 'Exact'],
      ['95% CI, upper', '4.4', 'Approximate', 'Page 1 only'],
    ] as const) {
      const read = values
        .getByRole('group', { name: field, exact: true })
        .getByRole('listitem')
        .filter({ has: page.getByRole('button', { name: value }) })
        .first()
      const landing = (within: Locator) =>
        within.getByText(/^(Exact|Approximate|Page \d+ only|Not found)$/)
      await expect(landing(read)).toHaveText(declared)
      await read.getByRole('button', { name: value }).click()
      await expect(landing(page.getByRole('figure'))).toHaveText(landed)
      await expect(landing(read)).toHaveText(landed)
    }
    await settled(page)
    await expectAccessible(page)
  })

  test('the value open shows after the paper: who read it and when, where the paper says it, and the read it differs from', async ({
    page,
  }) => {
    await page.goto(
      await paperWhere(
        page,
        (_, p) => p.file === '/evidence/evidence-paper.pdf',
      ),
    )
    const value = section(page, 'The value')
    await expect(value).toContainText('Open a value to see who read it')
    await section(page, 'Values read')
      .getByRole('group', { name: 'Participants', exact: true })
      .getByRole('button', { name: '1,284' })
      .click()
    await expect(
      value.getByRole('heading', { name: 'Participants: 1,284' }),
    ).toBeVisible()
    await expect(
      value.getByRole('region'),
      'the pane is its one region',
    ).toHaveCount(0)
    await expect(
      value.getByRole('list', { name: 'Who read this value' }),
    ).toContainText(/Read by .+: 1,284/)
    await expect(value).toContainText(/Differ(s|ed) from\s*1,248, read by \w+/)
    await expect(value.getByText('Exact', { exact: true })).toBeVisible()
    await settled(page)
    await expectAccessible(page)
  })

  test('where two readers differ, Compare shows both, and keeping one settles it and lifts what held publishing', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('signed-off')))
    const open = section(page, 'Disagreements')
    await expect(open).toContainText(
      /Publishing is held by 1 unresolved disagreement in this topic, 1 on this paper/,
    )
    await expect(open).toContainText(
      /First read\s*[\d,]+ read by .+Second read\s*[\d,]+ read by/,
    )
    await expectAccessible(page)

    await open
      .getByRole('radiogroup', { name: 'Participants' })
      .getByRole('radio', { name: 'Keep the first' })
      .click()
    // It settles in place, and was the topic's last.
    await expect(open).toContainText(/Participants: settled on [\d,]+, by you/)
    const freed = open.getByRole('note').filter({
      hasText: 'Nothing holds this topic’s publishing now',
    })
    await expect(freed.getByRole('link')).toHaveAttribute(
      'href',
      /#\/topics\/t-\d+$/,
    )
    await expect(
      section(page, 'Values read').getByText('Settled on'),
    ).toBeVisible()
    await expectAccessible(page)

    // With nothing open, the section is not drawn.
    await page.reload()
    await expect(section(page, 'Values read')).toBeVisible()
    await expect(section(page, 'Disagreements')).toHaveCount(0)
  })

  test('a value read while a topic is extracting is recorded, and one that differs opens a disagreement', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const form = section(page, 'Extract a value')
    await expect(form).toBeVisible()
    const heldBefore = Number(
      (await section(page, 'Disagreements').textContent())?.match(
        /held by (\d+) unresolved/,
      )?.[1] ?? 0,
    )

    await field(form, 'Odds ratio').check()
    await form.getByLabel('Value').fill('9.99')
    await form.getByLabel('Page (optional)').fill('2')
    await form.getByRole('button', { name: 'Record value' }).click()
    await expect(form.getByRole('button', { name: 'Recorded' })).toBeVisible()
    await expect(form.getByLabel('Value')).toHaveValue('')

    const odds = section(page, 'Values read').getByRole('group', {
      name: 'Odds ratio',
    })
    await expect(odds.getByRole('button', { name: '9.99' })).toBeVisible()
    await expect(odds.getByText('Page 2 only', { exact: true })).toBeVisible()
    await expect(
      section(page, 'Disagreements').getByRole('heading', {
        name: 'Odds ratio',
      }),
    ).toBeVisible()
    await expect(section(page, 'Disagreements')).toContainText(
      `held by ${heldBefore + 1} unresolved disagreements`,
    )

    await expectAccessible(page)

    // An empty value is refused where it was typed.
    await form.getByRole('button', { name: 'Record value' }).click()
    await expect(
      form.getByText('Enter the value as the paper prints it.'),
    ).toBeVisible()
    await expect(form.getByLabel('Value')).toHaveAttribute(
      'aria-invalid',
      'true',
    )
    await expectAccessible(page)
  })

  test('a value that fails to record says so, and its retry sends it again', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const form = section(page, 'Extract a value')
    await field(form, 'Odds ratio').check()
    await form.getByLabel('Value').fill('8.88')
    await settled(page)
    await failNext(page)
    await form.getByRole('button', { name: 'Record value' }).click()
    const alert = form
      .getByRole('alert')
      .filter({ hasText: 'The value was not recorded' })
    await expect(alert).toBeVisible()
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(form.getByRole('button', { name: 'Recorded' })).toBeVisible()
    await expect(form.getByLabel('Value')).toHaveValue('')
    await expect(
      section(page, 'Values read').getByRole('group', { name: 'Odds ratio' }),
    ).toContainText(/8\.88\s*No place given/)
  })

  test('a value citing the passage selected in the paper records it there, at its page', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const form = section(page, 'Extract a value')
    const cite = form.getByRole('button', { name: 'Cite the selection' })
    await expect(cite).toBeDisabled()

    // Two words of the paper's text layer, selected.
    const found = await page.waitForFunction(() => {
      for (const span of document.querySelectorAll('.mc-pdf-text > span')) {
        const node = span.firstChild!
        const match = /[a-z]{4,} [a-z]{4,}/.exec(node.textContent!)
        if (!match) continue
        getSelection()!.setBaseAndExtent(
          node,
          match.index,
          node,
          match.index + match[0].length,
        )
        const { page } = (span.parentElement as HTMLElement).dataset
        return { words: match[0], page }
      }
    })
    const { words, page: at } = (await found.jsonValue()) as {
      words: string
      page: string
    }
    await expect(cite).toBeEnabled()
    await cite.click()
    await expect(form).toContainText(`Cites “${words}”`)
    await expect(form.getByLabel('Page (optional)')).toHaveValue(at)

    await field(form, 'Odds ratio').check()
    await form.getByLabel('Value').fill('7.77')
    await form.getByRole('button', { name: 'Record value' }).click()
    await expect(form.getByRole('button', { name: 'Recorded' })).toBeVisible()
    await expect(form.getByLabel('Page (optional)')).toHaveValue('')
    await expect(form).not.toContainText('Cites')

    const read = section(page, 'Values read')
      .getByRole('group', { name: 'Odds ratio' })
      .getByRole('button', { name: '7.77' })
    // Read again from the records, past the race a place opened as it is
    // recorded runs: it can land lowered to its page and stay there.
    await page.reload()
    await read.click()
    const excerpt = page.getByRole('figure')
    await expect(excerpt).toContainText(words)
    await expect(excerpt).toContainText('Exact')
    await expectAccessible(page)
  })

  test('typing another page over the cited one leaves the passage', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const form = section(page, 'Extract a value')
    await page.waitForFunction(() => {
      const node = document.querySelector('.mc-pdf-text > span')?.firstChild
      if (!node?.textContent) return false
      getSelection()!.setBaseAndExtent(node, 0, node, node.textContent.length)
      return true
    })
    await form.getByRole('button', { name: 'Cite the selection' }).click()
    await expect(form).toContainText('Cites “')
    await form.getByLabel('Page (optional)').fill('2')
    await expect(form).not.toContainText('Cites “')
  })

  test('Record value signs: it says so, and hovering it lights the key control, whose explanation links to signing', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const record = section(page, 'Extract a value').getByRole('button', {
      name: 'Record value',
    })
    await expect(record).toHaveAccessibleDescription('Signs with your passkey')
    const key = page.getByRole('button', { name: 'Key set up' })
    const shadow = () => key.evaluate((el) => getComputedStyle(el).boxShadow)
    await page.mouse.move(1, 1)
    const unlit = await shadow()
    await record.hover()
    await expect.poll(shadow).not.toBe(unlit)
    await key.hover()
    const explained = page.getByRole('dialog', { name: 'Your passkey' })
    await expect(explained).toBeVisible()
    await expect(
      explained.getByRole('link', { name: 'How signing works' }),
    ).toHaveAttribute('href', '/key-control')
    await expectAccessible(page)
  })

  test('a paper with no PDF shows an error whose retry asks again', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, (_, p) => !p.file))
    const alert = page
      .getByRole('alert')
      .filter({ hasText: 'This paper has no PDF to read.' })
    await expect(alert).toBeVisible()
    await expectAccessible(page)
    // The retry reaches the server again: it answers, or here, does not.
    await failNext(page)
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(
      page.getByRole('alert').filter({ hasText: 'The server did not answer.' }),
    ).toBeVisible()
    await expect(section(page, 'Values read')).toHaveCount(0)
  })

  test('a paper with no PDF under another topic is not found, not a missing PDF', async ({
    page,
  }) => {
    const db = await records(page)
    const paper = db.papers.find((p) => !p.file)!
    const other = db.topics.find((t) => t.id !== paper.topic)!
    await page.goto(`/app/#/topics/${other.id}/papers/${paper.id}`)
    await expect(screen(page, 'missing')).toBeVisible()
  })

  test('a paper under another topic is not found', async ({ page }) => {
    const db = await records(page)
    const paper = db.papers[0]!
    const other = db.topics.find((t) => t.id !== paper.topic)!
    await page.goto(`/app/#/topics/${other.id}/papers/${paper.id}`)
    await expect(screen(page, 'missing')).toBeVisible()
  })
})

test.describe('the paper screen at 375px', () => {
  test.use({ viewport: { width: 375, height: 812 } })
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a value opens the paper in a Drawer, and closing it returns focus to the value', async ({
    page,
  }) => {
    await page.goto(
      await paperWhere(
        page,
        (_, p) => p.file === '/evidence/evidence-paper.pdf',
      ),
    )
    await expect(screen(page, 'paper')).toBeVisible()
    await expect(page.getByRole('region', { name: 'The paper' })).toHaveCount(0)
    const value = section(page, 'Values read')
      .getByRole('group', { name: 'Participants', exact: true })
      .getByRole('button', { name: '1,284' })
    await value.click()
    const drawer = page.getByRole('dialog', { name: 'The paper' })
    await expect(drawer).toBeVisible()
    await expect(drawer.getByRole('figure')).toContainText(
      '1,284 patients treated with capecitabine or 5-FU',
    )
    await expectAccessible(page)
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(value).toBeFocused()
    // The Drawer leaves the page live, so the value's preview opens on the
    // returned focus; axe reads it once it has faded in.
    await expect(page.locator('.mc-popover')).toBeVisible()
    await faded(page)
    await expectAccessible(page)
  })
})

test.describe('the paper screen when its first request fails', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('the paper shows the error state, whose retry loads it', async ({
    page,
  }) => {
    const address = await paperWhere(page, inStage('voting'))
    await failNext(page)
    await page.goto(address)
    const alert = page
      .getByRole('alert')
      .filter({ hasText: 'The server did not answer.' })
    await expect(alert).toBeVisible()
    await alert.getByRole('button', { name: 'Try again' }).click()
    await expect(section(page, 'Values read')).toBeVisible()
    await expect(alert).toHaveCount(0)
  })
})

test.describe('keeping a read another hand has settled', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('keeping a read another hand has already settled is refused, says why, and leaves their read standing', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('signed-off')))
    await expect(screen(page, 'paper')).toBeVisible()
    await settled(page)
    const paper = new URL(page.url()).hash.split('/').pop()
    // Another tab settles it, keeping the second read.
    const second = await page.evaluate((paper) => {
      const key = 'review-desk:records:v4'
      const db = JSON.parse(sessionStorage.getItem(key)!)
      const open = db.disagreements.find(
        (d: { paper: string; resolved?: unknown }) =>
          d.paper === paper && !d.resolved,
      )
      const read = db.extractions.find(
        (x: { id: string }) => x.id === open.extractions[1],
      )
      open.resolved = {
        by: db.people.find((p: { id: string }) => p.id !== db.me).id,
        at: new Date().toISOString(),
        value: read.value,
      }
      sessionStorage.setItem(key, JSON.stringify(db))
      return read.value as string
    }, paper)
    await section(page, 'Disagreements')
      .getByRole('radiogroup', { name: 'Participants' })
      .getByRole('radio', { name: 'Keep the first' })
      .click()
    await expect(
      section(page, 'Disagreements')
        .getByRole('alert')
        .filter({ hasText: 'not saved' }),
    ).toContainText('The choice was not saved: The disagreement is resolved.')
    const db = await records(page)
    const kept = db.disagreements.filter((d) => d.paper === paper && d.resolved)
    expect(kept).toHaveLength(1)
    expect(kept[0]!.resolved!.value).toBe(second)
  })
})

test.describe('resolving a disagreement while the server is slow', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('a choice already on its way is not overtaken, and what is saved is the read, nothing more', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('signed-off')))
    await expect(screen(page, 'paper')).toBeVisible()
    await page.evaluate(() =>
      sessionStorage.setItem(
        'review-desk:server',
        JSON.stringify({ latency: 600, failures: 0 }),
      ),
    )
    const keep = section(page, 'Disagreements').getByRole('radiogroup', {
      name: 'Participants',
    })
    await keep.getByRole('radio', { name: 'Keep the first' }).click()
    await keep.getByRole('radio', { name: 'Keep the second' }).click()
    await expect(
      section(page, 'Disagreements').getByText('Nothing holds this topic’s'),
    ).toBeVisible()
    await expect(page.getByText('The choice was not saved')).toHaveCount(0)

    const db = await records(page)
    const [settled] = db.disagreements.filter((d) => d.resolved)
    expect(Object.keys(settled!.resolved!).sort()).toEqual([
      'at',
      'by',
      'value',
    ])
  })
})

test.describe('extracting a paper end to end', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  test('the default field is the next the person has not read, each said read or not, and a record moves on to the next', async ({
    page,
  }) => {
    const db = await records(page)
    const address = await paperWhere(page, inStage('extracting'))
    const paperId = address.split('/').pop()!
    const topic = db.papers.find((p) => p.id === paperId)!.topic
    const fields = db.protocols
      .filter((p) => p.topic === topic)
      .reduce((a, b) => (a.version > b.version ? a : b)).fields
    await page.goto(address)
    const form = section(page, 'Extract a value')
    const options = form
      .getByRole('group', { name: 'Field' })
      .getByRole('radio')
    await expect(options).toHaveCount(fields.length)
    // Ada has read nothing here; another reader has read the first.
    await expect(options.first()).toBeChecked()
    await expect(options.first()).toHaveAccessibleDescription(
      /read by .+, not you/,
    )
    const progress = () =>
      said(screen(page, 'paper').locator('.paper-progress'))
    await expect
      .poll(progress)
      .toMatch(new RegExp(`^You’ve read 0 of ${fields.length} fields`))

    await form.getByLabel('Value').fill('1')
    await form.getByRole('button', { name: 'Record value' }).click()
    await expect(options.nth(1)).toBeChecked()
    await expect(options.first()).toHaveAccessibleDescription('read by you')
    await expect(form.getByLabel('Value')).toBeFocused()
    await expect
      .poll(progress)
      .toMatch(new RegExp(`^You’ve read 1 of ${fields.length} fields`))
  })

  test('after the person’s last field the form gives way to the next paper', async ({
    page,
  }) => {
    const db = await records(page)
    const address = await paperWhere(page, inStage('extracting'))
    const paperId = address.split('/').pop()!
    const topic = db.papers.find((p) => p.id === paperId)!.topic
    await page.goto(address)
    const form = section(page, 'Extract a value')
    const options = form
      .getByRole('group', { name: 'Field' })
      .getByRole('radio')
    await expect(options.first()).toBeVisible()
    const n = await options.count()
    for (let i = 0; i < n; i++) {
      await form.getByLabel('Value').fill(String(i + 1))
      await form.getByRole('button', { name: 'Record value' }).click()
      if (i < n - 1) await expect(options.nth(i + 1)).toBeChecked()
    }
    await expect(form).toContainText('You’ve read every field on this paper.')
    const onward = form.getByRole('link', { name: /^Next paper: / })
    await expect(onward).toHaveAttribute(
      'href',
      new RegExp(`#/topics/${topic}/papers/pa-\\d+$`),
    )
    await expectAccessible(page)
    await onward.click()
    await expect(page).not.toHaveURL(new RegExp(`${paperId}$`))
    await expect(section(page, 'Extract a value')).toContainText('Record value')
  })

  test('the next paper starts afresh, with nothing settled on the last one carried over', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const disagreements = section(page, 'Disagreements')
    await disagreements
      .getByRole('radiogroup')
      .first()
      .getByRole('radio', { name: 'Keep the first' })
      .click()
    await expect(disagreements.locator('.paper-settled')).toBeVisible()

    const form = section(page, 'Extract a value')
    const options = form
      .getByRole('group', { name: 'Field' })
      .getByRole('radio')
    await expect(options.first()).toBeVisible()
    const n = await options.count()
    for (let i = 0; i < n; i++) {
      await form.getByLabel('Value').fill(String(i + 1))
      await form.getByRole('button', { name: 'Record value' }).click()
      if (i < n - 1) await expect(options.nth(i + 1)).toBeChecked()
    }
    const address = page.url()
    await form.getByRole('link', { name: /^Next paper: / }).click()
    await expect(page).not.toHaveURL(address)
    await expect(section(page, 'Extract a value')).toContainText('Record value')
    await expect(page.locator('.paper-settled')).toHaveCount(0)
  })

  test('citing the selection fills an empty value with its words', async ({
    page,
  }) => {
    await page.goto(await paperWhere(page, inStage('extracting')))
    const form = section(page, 'Extract a value')
    const words = await page.waitForFunction(() => {
      const node = document.querySelector('.mc-pdf-text > span')?.firstChild
      if (!node?.textContent?.trim()) return false
      getSelection()!.setBaseAndExtent(node, 0, node, node.textContent.length)
      return node.textContent.trim()
    })
    await form.getByRole('button', { name: 'Cite the selection' }).click()
    await expect(form.getByLabel('Value')).toHaveValue(
      (await words.jsonValue()) as string,
    )
  })
})

test.describe('settling a disagreement in place', () => {
  test.beforeEach(({ page }) => answering(page, { latency: 0, failures: 0 }))

  const keepFirst = (page: Page) =>
    section(page, 'Disagreements')
      .getByRole('radiogroup', { name: 'Participants' })
      .getByRole('radio', { name: 'Keep the first' })
      .click()

  test('the kept value flies to its settled line, lifted', async ({ page }) => {
    await page.goto(await paperWhere(page, inStage('signed-off')))
    await settled(page)
    // Slowed, so the flight is read in the air.
    await page.evaluate(() =>
      document.documentElement.style.setProperty('--mc-pace', '20'),
    )
    await keepFirst(page)
    const value = section(page, 'Disagreements').locator('.paper-settled-value')
    await expect(value).toHaveAttribute('data-lifted', '')
    const moving = await value.evaluate((el) =>
      el
        .getAnimations()
        .some((a) =>
          (a.effect as KeyframeEffect)
            .getKeyframes()
            .some((k) => 'translate' in k || 'transform' in k),
        ),
    )
    expect(moving).toBe(true)
  })

  for (const stop of STOPS)
    test(`under ${stop} the kept value only fades in`, async ({ page }) => {
      await page.goto(await paperWhere(page, inStage('signed-off')))
      await settled(page)
      await labelledByGuard(page)
      await page.emulateMedia({
        reducedMotion: stop === 'reduce' ? 'reduce' : 'no-preference',
      })
      await page.evaluate((still) => {
        document.documentElement.classList.toggle('still', still)
        document.documentElement.style.setProperty('--mc-pace', '20')
      }, stop === 'still')
      await keepFirst(page)
      const value = section(page, 'Disagreements').locator(
        '.paper-settled-value',
      )
      await expect(value).toBeVisible()
      await expectFadeOnly(value)
    })
})
