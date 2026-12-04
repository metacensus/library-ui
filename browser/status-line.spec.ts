import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { expectSaidInWords } from './rules/words'

type State = 'idle' | 'busy' | 'done' | 'failed'

const FAILED = 'Not saved: the connection dropped. Your answer is still here.'

const STATES: [State, string][] = [
  ['idle', 'Nothing to save yet.'],
  ['busy', 'Saving your answer.'],
  ['done', 'Saved.'],
  ['failed', FAILED],
]

const show = (page: Page, state: State, words: string) =>
  page.evaluate(
    ([state, words]) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      mount(
        h(
          'main',
          null,
          h('h1', null, 'StatusLine'),
          h(ui.Button, { variant: 'secondary' }, 'Save'),
          h(ui.StatusLine, {
            id: 'save-status',
            state,
            fix: h(ui.Button, { variant: 'secondary' }, 'Try again'),
            children: words,
          }),
        ),
      )
    },
    [state, words] as const,
  )

test('stepping the state moves the words between the status and the alert, both always in the DOM', async ({
  page,
}) => {
  await page.goto('/')
  const status = page.locator('[role="status"]')
  const alert = page.locator('[role="alert"]')
  for (const [state, words] of STATES) {
    await show(page, state, words)
    await expect(status).toBeAttached()
    await expect(alert).toBeAttached()
    const said = state === 'failed' ? alert : status
    const silent = state === 'failed' ? status : alert
    await expect(said).toHaveText(words)
    await expect(silent).toHaveText('')
    await expectSaidInWords(said, words.replace(/\.$/, ''))
    await expectSaidInWords(
      page.locator('#save-status'),
      words.replace(/\.$/, ''),
    )
  }
})

test('the fix is in the DOM only when failed, outside both regions, and the next Tab stop after the button before it', async ({
  page,
  browserName,
}) => {
  await page.goto('/')
  for (const [state, words] of STATES.slice(0, 3)) {
    await show(page, state, words)
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  }
  await show(page, 'failed', FAILED)
  const fix = page.getByRole('button', { name: 'Try again' })
  await expect(fix).toHaveCount(1)
  await expect(
    page.locator('[role="status"] button, [role="alert"] button'),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'Save' }).focus()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(fix).toBeFocused()
})

test('each state draws its glyph, and with `still` the busy glyph stops', async ({
  page,
}) => {
  await page.goto('/')
  const expected = { idle: 0, busy: 1, done: 1, failed: 1 }
  for (const [state, words] of STATES) {
    await show(page, state, words)
    await expect(page.locator('#save-status svg')).toHaveCount(expected[state])
  }
  await show(page, 'busy', 'Saving your answer.')
  const name = () =>
    page
      .locator('#save-status svg')
      .evaluate((el) => getComputedStyle(el).animationName)
  expect(await name()).not.toBe('none')
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await name()).toBe('none')
})

for (const scheme of ['light', 'dark'] as const)
  for (const [state, words] of STATES)
    test(`a ${state} StatusLine has no accessibility violations in ${scheme}`, async ({
      page,
    }) => {
      await page.goto('/')
      await page.emulateMedia({ colorScheme: scheme })
      await show(page, state, words)
      await expect(page.locator('#save-status')).toContainText(
        words.slice(0, 5),
      )
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })

test("a failed StatusLine starts its words at the band's padding", async ({
  page,
}) => {
  await page.goto('/')
  await show(page, 'failed', FAILED)
  const inset = await page.evaluate(() => {
    const line = document.getElementById('save-status')!
    const words = line.querySelector('[role="alert"] span')!
    const left = (el: Element) => el.getBoundingClientRect().left
    return Math.round(left(words) - left(line))
  })
  // The border, the padding and the alert glyph before the words.
  const padding = await page.evaluate(() => {
    const line = document.getElementById('save-status')!
    const glyph = line.querySelector('[role="alert"] svg')!
    return Math.round(
      glyph.getBoundingClientRect().left - line.getBoundingClientRect().left,
    )
  })
  expect(padding).toBe(13)
  expect(inset).toBeGreaterThan(padding)
})
