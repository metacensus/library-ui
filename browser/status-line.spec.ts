import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { faded } from './rules/fade'
import { expectSaidInWords } from './rules/words'
import type { RefObject } from 'react'

/** Compile-only: `ref` is typed for the outer div. */
export function typeChecks(ui: typeof window.harness.ui) {
  const divRef = { current: null } as RefObject<HTMLDivElement | null>
  ui.StatusLine({ ref: divRef, state: 'idle', children: 'Saved.' })
}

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
      return mount(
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
      await faded(page)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    })

for (const width of [800, 320])
  test(`a failed StatusLine's words and fix start at the band's padding at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await show(page, 'failed', FAILED)
    await expect(page.locator('#save-status [role="alert"] svg')).toBeAttached()
    const at = await page.evaluate(() => {
      const root = document.getElementById('save-status')!
      const box = (selector: string) =>
        root.querySelector(selector)!.getBoundingClientRect()
      const line = root.getBoundingClientRect()
      return {
        glyph: Math.round(box('[role="alert"] svg').left - line.left),
        fix: Math.round(box('.mc-status-line-fix').left - line.left),
        top: Math.round(box('[role="alert"]').top - line.top),
      }
    })
    // One border and 0.75rem of padding, and the empty status region takes
    // no row, so nothing is pushed in or down.
    expect(at.glyph).toBe(13)
    // Beside the fix the words sit on its baseline, so only the wrapped band
    // fixes their top and the fix's start.
    if (width === 320) {
      expect(at.top).toBe(9)
      expect(at.fix).toBe(13)
    }
  })

test('a busy line fades in once the wait lasts, and once shown is held while the status says the next state', async ({
  page,
}) => {
  await page.goto('/')
  await show(page, 'busy', 'Saving your answer.')
  const status = page.locator('[role="status"]')
  await expect(status).toHaveText('Saving your answer.')
  const opacity = () =>
    status.evaluate((el) => Number(getComputedStyle(el).opacity))
  expect(await opacity()).toBeLessThan(0.5)
  await expect.poll(opacity).toBe(1)
  await show(page, 'done', 'Saved.')
  await expect(status).toHaveText('Saved.')
  const line = page.locator('.mc-status-line')
  await expect(line).toHaveClass(/mc-status-line-busy/)
  await expect(line.locator(':scope > [aria-hidden="true"]')).toHaveText(
    'Saving your answer.',
  )
  await expect(line).toHaveClass(/mc-status-line-done/)
  await expect(line.locator(':scope > [aria-hidden="true"]')).toHaveCount(0)
  await show(page, 'busy', 'Saving your answer.')
  await show(page, 'done', 'Saved.')
  await expect(line).toHaveClass(/mc-status-line-done/)
  await expect(status).toHaveText('Saved.')
})
