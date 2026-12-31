import AxeBuilder from '@axe-core/playwright'
import { expect, fresh, test, type Page } from './shared'
import { expectFadeOnly, hold, landed, release, stops } from './rules/motion'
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

test('each state draws its glyph, and under reduced motion the busy glyph holds still', async ({
  page,
}) => {
  const expected = { idle: 0, busy: 1, done: 1, failed: 1 }
  // The glyph as it reads now: not the copy its swap is blurring out.
  const glyph = page.locator(
    '#save-status .mc-status-line-glyph > :not(.mc-swap-out) svg',
  )
  for (const [state, words] of STATES) {
    await show(page, state, words)
    await expect(glyph).toHaveCount(expected[state])
  }
  await show(page, 'busy', 'Saving your answer.')
  // The turn runs on `--mc-move`, so a stop holds it at rest halfway round.
  const halfway = () =>
    glyph.evaluate((el) => {
      const [turn] = el.getAnimations()
      // Held there, so a slow runner's clock cannot turn it on before the read.
      turn!.pause()
      turn!.currentTime = Number(turn!.effect!.getComputedTiming().duration) / 2
      return getComputedStyle(el).rotate
    })
  expect(await halfway()).toBe('180deg')
  await stops(page, async () => {
    expect(['none', '0deg']).toContain(await halfway())
  })
})

for (const scheme of ['light', 'dark'] as const)
  for (const [state, words] of STATES)
    test(
      `a ${state} StatusLine has no accessibility violations in ${scheme}`,
      { tag: '@chromium-only' },
      async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme })
        await show(page, state, words)
        await expect(page.locator('#save-status')).toContainText(
          words.slice(0, 5),
        )
        // A failed line fades in; axe reads its colours once it has.
        await landed(page)
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual(
          [],
        )
      },
    )

for (const width of [800, 320])
  test(`a failed StatusLine's words and fix start at the band's padding at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await fresh(page)
    await show(page, 'failed', FAILED)
    await expect(page.locator('#save-status [role="alert"]')).toHaveText(FAILED)
    await landed(page)
    const at = await page.evaluate(() => {
      const root = document.getElementById('save-status')!
      const box = (selector: string) =>
        root.querySelector(selector)!.getBoundingClientRect()
      const line = root.getBoundingClientRect()
      return {
        glyph: Math.round(box('.mc-status-line-glyph svg').left - line.left),
        fix: Math.round(box('.mc-status-line-fix').left - line.left),
        top: Math.round(box('.mc-status-line-words').top - line.top),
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
  await show(page, 'busy', 'Saving your answer.')
  const status = page.locator('#save-status [role="status"]')
  await expect(status).toHaveText('Saving your answer.')
  const delays = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        '#save-status :is(.mc-status-line-glyph, [role="status"])',
      ),
    ].map((el) => {
      const [fade] = el
        .getAnimations()
        .filter((a) => (a as CSSAnimation).animationName === 'mc-appear')
      return fade?.effect?.getComputedTiming().delay
    }),
  )
  expect(delays).toEqual([300, 300])
  // Run in the page, so no round trip eats into the 500ms hold.
  const steps = await page.evaluate(async () => {
    const { ui, h, mount } = window.harness
    const line = (state: 'busy' | 'done', words: string) =>
      mount(h(ui.StatusLine, { id: 'save-status', state, children: words }))
    const read = () => {
      const el = document.getElementById('save-status')!
      return {
        drawn: el.className,
        // The held words as they read now: not the copy fading out.
        held:
          el.querySelector(
            '.mc-status-line-held[aria-hidden="true"] .mc-swap > :not(.mc-swap-out)',
          )?.textContent || undefined,
        // The words as they read now: not the copy the swap is fading out.
        said: el.querySelector('[role="status"] .mc-swap > :not(.mc-swap-out)')
          ?.textContent,
      }
    }
    const done = () =>
      new Promise<number>((resolve) => {
        const at = performance.now()
        const el = document.getElementById('save-status')!
        const watch = new MutationObserver(() => {
          if (!el.classList.contains('mc-status-line-done')) return
          watch.disconnect()
          resolve(performance.now() - at)
        })
        watch.observe(el, { attributes: true })
      })
    await line('done', 'Saved.')
    await line('busy', 'Saving your answer.')
    await new Promise((resolve) => setTimeout(resolve, 400))
    await line('done', 'Saved.')
    const shown = read()
    const heldFor = await done()
    const after = read()
    // A wait shorter than the delay is never drawn.
    await line('busy', 'Saving your answer.')
    await line('done', 'Saved.')
    return { shown, heldFor, after, quick: read() }
  })
  expect(steps.shown).toEqual({
    drawn: 'mc-status-line mc-status-line-busy',
    held: 'Saving your answer.',
    said: 'Saved.',
  })
  expect(steps.heldFor).toBeGreaterThan(0)
  for (const state of [steps.after, steps.quick])
    expect(state).toEqual({
      drawn: 'mc-status-line mc-status-line-done',
      held: undefined,
      said: 'Saved.',
    })
})

test("when the hold ends, the held words fade out as the status's fade in, in one cell, with neither region remounted", async ({
  page,
}) => {
  /** Mounts busy, holds it 400ms, mounts done; once the hold ends, returns
   *  the animations then running on the held copy and the status, and
   *  whether the status is the node it was. */
  const endHold = () =>
    page.evaluate(async () => {
      const { ui, h, mount } = window.harness
      const line = (state: 'busy' | 'done', words: string) =>
        mount(h(ui.StatusLine, { id: 'save-status', state, children: words }))
      const el = () => document.getElementById('save-status')!
      await line('busy', 'Saving your answer.')
      const status = el().querySelector('[role="status"]')
      await new Promise((resolve) => setTimeout(resolve, 400))
      await line('done', 'Saved.')
      await new Promise<void>((resolve) => {
        const watch = new MutationObserver(() => {
          if (!el().classList.contains('mc-status-line-done')) return
          watch.disconnect()
          resolve()
        })
        watch.observe(el(), { attributes: true })
      })
      const names = (selector: string) =>
        el()
          .querySelector(selector)!
          .getAnimations()
          .map((a) => (a as CSSAnimation).animationName)
      return {
        held: names('.mc-status-line-held .mc-swap-out'),
        status: names('[role="status"]'),
        same: el().querySelector('[role="status"]') === status,
        cell: el().querySelector('.mc-status-line-cell > [role="status"]')
          ?.nextElementSibling?.className,
      }
    })
  expect(await endHold()).toEqual({
    held: ['mc-vanish'],
    status: ['mc-status-line-release'],
    same: true,
    cell: 'mc-status-line-held',
  })
  await stops(page, async () => {
    await hold(page)
    await endHold()
    await expectFadeOnly(page.locator('.mc-status-line-cell'))
    await release(page)
    await landed(page)
  })
})

test('the hold waits out `--mc-delay-wait` as the root sets it', async ({
  page,
}) => {
  /** Whether a busy line `ms` long is held once done, the token at `delay`. */
  const heldAfter = (delay: string, ms: number) =>
    page.evaluate(
      async ([delay, ms]) => {
        const { ui, h, mount } = window.harness
        document.documentElement.style.setProperty('--mc-delay-wait', delay)
        const line = (state: 'busy' | 'done', words: string) =>
          mount(
            h(ui.StatusLine, {
              key: delay,
              id: 'save-status',
              state,
              children: words,
            }),
          )
        await line('done', 'Saved.')
        await line('busy', 'Saving your answer.')
        await new Promise((resolve) => setTimeout(resolve, ms))
        await line('done', 'Saved.')
        const held = document
          .getElementById('save-status')!
          .classList.contains('mc-status-line-busy')
        document.documentElement.style.removeProperty('--mc-delay-wait')
        return held
      },
      [delay, ms] as const,
    )
  expect(await heldAfter('0ms', 100)).toBe(true)
  expect(await heldAfter('1s', 600)).toBe(false)
})
