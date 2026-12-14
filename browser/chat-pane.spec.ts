import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SUGGESTIONS = ['One', 'Two', 'Three', 'Four']

/** A ChatPane named "Agent", 30rem tall, over a thread, whose sends and
 *  suggestions it records on window. */
const mount = (page: Page) =>
  page.evaluate((suggestions) => {
    const { ui, h, mount } = window.harness
    const w = window as unknown as { sent: string[]; suggested: string[] }
    w.sent = []
    w.suggested = []
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Survey'),
        h(
          'div',
          { style: { height: '30rem' } },
          h(ui.ChatPane, {
            title: 'Agent',
            suggestions,
            onSuggest: (t: string) => w.suggested.push(t),
            onSend: (t: string) => w.sent.push(t),
            children: [
              h(ui.ChatMessage, {
                key: 1,
                from: 'member',
                children: 'Which outcome?',
              }),
              h(ui.ChatMessage, {
                key: 2,
                from: 'agent',
                children: 'Grade 2+ toxicity.',
              }),
              h(ui.ChatBlock, {
                key: 3,
                edge: 'agent',
                title: 'Source',
                children: 'Table 2.',
              }),
              h(ui.ChatBlock, {
                key: 4,
                edge: 'code',
                children: h('code', null, 'select 1'),
              }),
            ],
          }),
        ),
      ),
    )
  }, SUGGESTIONS)

const composer = (page: Page) =>
  page.getByRole('textbox', { name: 'Message the agent' })
const rail = (page: Page) =>
  page.getByRole('button', { name: 'Agent', exact: true })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await mount(page)
})

test('the thread is a polite log', async ({ page }) => {
  const log = page.getByRole('log')
  await expect(log).toHaveAttribute('aria-live', 'polite')
  await expect(log).toContainText('Grade 2+ toxicity.')
})

test('folding leaves a 48px rail holding focus, and unfolding puts focus in the composer with its draft kept', async ({
  page,
}) => {
  await composer(page).fill('half a thought')
  await page.getByRole('button', { name: 'Fold Agent' }).click()
  await expect(rail(page)).toBeFocused()
  expect((await page.locator('.mc-chat-pane').boundingBox())!.width).toBe(48)
  await expect(page.getByRole('log')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(composer(page)).toBeFocused()
  await expect(composer(page)).toHaveValue('half a thought')
  expect((await page.locator('.mc-chat-pane').boundingBox())!.width).toBe(400)
})

test('only the first three suggestions show, and one reports its text', async ({
  page,
}) => {
  const foot = page.locator('.mc-chat-suggestions')
  await expect(foot.getByRole('button')).toHaveText(['One', 'Two', 'Three'])
  await foot.getByRole('button', { name: 'Two' }).click()
  expect(
    await page.evaluate(
      () => (window as never as { suggested: string[] }).suggested,
    ),
  ).toEqual(['Two'])
})

test('Enter sends the text and clears the composer, and Shift+Enter breaks the line', async ({
  page,
}) => {
  await composer(page).fill('first')
  await composer(page).press('Shift+Enter')
  await composer(page).pressSequentially('second')
  await expect(composer(page)).toHaveValue('first\nsecond')
  await composer(page).press('Enter')
  expect(
    await page.evaluate(() => (window as never as { sent: string[] }).sent),
  ).toEqual(['first\nsecond'])
  await expect(composer(page)).toHaveValue('')
})

test('the thread follows its newest entry until the reader scrolls up', async ({
  page,
}) => {
  const add = (text: string) =>
    page.evaluate((text) => {
      const p = document.createElement('p')
      p.textContent = text
      p.style.height = '40px'
      document.querySelector('[role=log]')!.append(p)
    }, text)
  const gap = () =>
    page
      .getByRole('log')
      .evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)
  for (let i = 0; i < 12; i++) await add(`line ${i}`)
  await expect.poll(gap).toBeLessThan(2)
  await page.getByRole('log').evaluate(
    (el) =>
      new Promise<void>((done) => {
        el.addEventListener('scroll', () => done(), { once: true })
        el.scrollTop = 0
      }),
  )
  await expect
    .poll(() => page.getByRole('log').evaluate((el) => el.scrollTop))
    .toBe(0)
  await add('late')
  expect(await gap()).toBeGreaterThan(100)
})

test('the thread keeps its place across a fold: where the reader left it, or the foot', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h('h1', null, 'Survey'),
        h(
          'div',
          { style: { height: '20rem' } },
          h(ui.ChatPane, {
            title: 'Agent',
            onSend: () => {},
            children: Array.from({ length: 20 }, (_, i) =>
              h(ui.ChatMessage, {
                key: i,
                from: 'agent',
                children: `line ${i}`,
              }),
            ),
          }),
        ),
      ),
    )
  })
  const log = () => page.getByRole('log')
  const refold = async () => {
    await page.getByRole('button', { name: 'Fold Agent' }).click()
    await rail(page).click()
  }
  await expect
    .poll(() =>
      log().evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThan(2)
  await refold()
  await expect
    .poll(() =>
      log().evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThan(2)
  await log().evaluate(
    (el) =>
      new Promise<void>((done) => {
        el.addEventListener('scroll', () => done(), { once: true })
        el.scrollTop = 0
      }),
  )
  await expect.poll(() => log().evaluate((el) => el.scrollTop)).toBe(0)
  await refold()
  await expect.poll(() => log().evaluate((el) => el.scrollTop)).toBe(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`axe finds nothing, ${scheme}, unfolded and folded`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    const axe = () =>
      new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    expect((await axe()).violations).toEqual([])
    await page.getByRole('button', { name: 'Fold Agent' }).click()
    expect((await axe()).violations).toEqual([])
  })
}
