import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { runsAxe } from './review-desk'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import {
  CommentThread,
  type PersonActor,
  type ThreadComment,
} from '@metacensus/library-ui'
import { contrast, drawn } from './rules/contrast'
import { labelledByGuard } from './rules/labelled-by'
import { expectFadeOnly, expectInstant, landed, stops } from './rules/motion'

/** Compile-only: a tool neither comments nor resolves. */
export function typeChecks(ui: typeof window.harness.ui) {
  const tool = { kind: 'tool', name: 'extractor v3' } as const
  ui.CommentThread({
    about: 'The dose',
    level: 3,
    // @ts-expect-error a comment's author is a person
    comments: [{ id: 'a', author: tool, at: '2026-12-01', body: 'Six' }],
  })
  ui.CommentThread({
    about: 'The dose',
    level: 3,
    comments: [],
    // @ts-expect-error a thread is resolved by a person
    resolved: { by: tool, at: '2026-12-01' },
  })
}

const example: PersonActor = { kind: 'person', name: 'A. Example' }
const sample: PersonActor = { kind: 'person', name: 'B. Sample' }
const comments: ThreadComment[] = [
  {
    id: 'a',
    author: example,
    at: '2026-12-01T10:40:00Z',
    body: 'Is 46% right?',
  },
  {
    id: 'b',
    author: sample,
    at: '2026-12-02T09:05:00Z',
    body: 'Page 4 says 46%.',
  },
]
const resolved = { by: sample, at: '2026-12-02T14:05:00Z' }
const text = 'The table says 42%.'

/** Mounts a thread with every callback, logged to `window.calls`; each
 *  promise waits for `settle`, and resolving or reopening then mounts it again. */
const mount = (page: Page, { isResolved = false } = {}) =>
  page.evaluate(
    ({ comments, example, resolved, isResolved }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const render = (isResolved: boolean): Promise<void> =>
        mount(
          h(
            'main',
            null,
            h('h1', null, 'Survey'),
            h(
              'p',
              null,
              'Before you cite it, ',
              h('a', { href: '#dose' }, 'Go to the thread'),
              ' on its dose.',
            ),
            h(ui.CommentThread, {
              id: 'dose',
              about: 'The dose',
              level: 2,
              comments,
              resolved: isResolved ? resolved : undefined,
              me: example,
              onReply: (text: string) =>
                new Promise<void>((resolve, reject) =>
                  window.calls.push(['reply', text, resolve, reject]),
                ),
              onResolve: () =>
                new Promise<void>((resolve, reject) =>
                  window.calls.push([
                    'resolve',
                    null,
                    () => render(true).then(resolve),
                    reject,
                  ]),
                ),
              onReopen: () =>
                new Promise<void>((resolve, reject) =>
                  window.calls.push([
                    'reopen',
                    null,
                    () => render(false).then(resolve),
                    reject,
                  ]),
                ),
            }),
          ),
        )
      return render(isResolved)
    },
    { comments, example, resolved, isResolved },
  )

const calls = (page: Page) =>
  page.evaluate(() =>
    window.calls.map((call) => call.slice(0, 2).filter((v) => v !== null)),
  )

/** Settles the latest call to `name`'s promise. */
const settle = (
  page: Page,
  outcome: 'resolve' | 'reject',
  name: 'reply' | 'resolve' | 'reopen' = 'reply',
) =>
  page.evaluate(
    ([outcome, name]) => {
      const call = window.calls.filter(([n]) => n === name).at(-1)!
      const settle = call[outcome === 'resolve' ? 2 : 3] as (e?: Error) => void
      settle(new Error('The connection dropped.'))
    },
    [outcome, name] as const,
  )

const box = (page: Page) => page.getByRole('textbox', { name: 'Your reply' })
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const line = (page: Page) => page.locator('.mc-status-line')

/** Stretches the kit's enter and exit, so a check made under load still finds
 *  the animation running. */
const slow = (page: Page) =>
  page.evaluate(() => {
    for (const name of ['--mc-duration-enter', '--mc-duration-exit'])
      document.documentElement.style.setProperty(name, '5s')
  })
/** The chip shown: a leaving copy follows it while it swaps. */
const chip = (page: Page) => page.locator('.mc-status-chip').first()

test.beforeEach(async ({ page }) => {
  await labelledByGuard(page)
})

test('open, it says Open and has a labelled reply box; with no callbacks it has no form and no button', async ({
  page,
}) => {
  await mount(page)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('The dose')
  await expect(chip(page)).toHaveText('Open')
  await expect(box(page)).toBeVisible()
  await expect(line(page)).toHaveText('You reply as A. Example')
  await page.evaluate(
    ({ comments }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.CommentThread, { about: 'The dose', level: 2, comments }),
      )
    },
    { comments },
  )
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeVisible()
  await expect(page.locator('form, button, textarea')).toHaveCount(0)
  await expect(page.locator('summary')).toContainText(
    '2 comments · last by B. Sample, 2 Dec 2026, 09:05 UTC',
  )
})

test('an empty reply sends nothing and says so in the field', async ({
  page,
}) => {
  await mount(page)
  await button(page, 'Reply').click()
  expect(await calls(page)).toEqual([])
  await expect(box(page)).toBeFocused()
  await expect(box(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(box(page)).toHaveAccessibleDescription('Write a reply first.')
  await box(page).fill(text)
  await expect(box(page)).not.toHaveAttribute('aria-invalid')
})

test('while a reply is pending a second submit sends nothing and the line is busy; once sent the box is empty', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill(text)
  await button(page, 'Reply').click()
  await expect(line(page)).toHaveClass(/mc-status-line-busy/)
  await expect(page.locator('form')).toHaveAttribute('aria-busy', 'true')
  // The busy button is aria-disabled, which Playwright will not press.
  await button(page, 'Reply').click({ force: true })
  await button(page, 'Reply and resolve').click()
  expect(await calls(page)).toEqual([['reply', text]])
  await settle(page, 'resolve')
  await expect(line(page)).toHaveClass(/mc-status-line-done/)
  await expect(line(page)).toHaveText('Reply sent')
  await expect(box(page)).toHaveValue('')
})

test('Cmd or Ctrl+Enter in the reply box sends the reply', async ({ page }) => {
  await mount(page)
  await box(page).fill(text)
  await box(page).press('ControlOrMeta+Enter')
  expect(await calls(page)).toEqual([['reply', text]])
  await expect(box(page)).toHaveValue(text)
})

test('a failed reply keeps its text and says so, and Try again sends it again', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill(text)
  await button(page, 'Reply').click()
  await settle(page, 'reject')
  await expect(line(page)).toHaveClass(/mc-status-line-failed/)
  await expect(page.getByRole('alert')).toHaveText(
    'Not sent. Your reply is still here.',
  )
  await expect(box(page)).toHaveValue(text)
  await button(page, 'Try again').click()
  await expect(line(page)).toHaveClass(/mc-status-line-busy/)
  expect(await calls(page)).toEqual([
    ['reply', text],
    ['reply', text],
  ])
})

test('with text in the box Resolve reads Reply and resolve, and replies before it resolves; focus goes to the summary, and on Reopen to the box', async ({
  page,
}) => {
  await mount(page)
  await expect(button(page, 'Resolve')).toBeVisible()
  await box(page).fill(text)
  await button(page, 'Reply and resolve').click()
  expect(await calls(page)).toEqual([['reply', text]])
  await settle(page, 'resolve')
  await expect.poll(() => calls(page)).toEqual([['reply', text], ['resolve']])
  await settle(page, 'resolve', 'resolve')
  await expect(page.locator('summary')).toBeFocused()
  await expect(chip(page)).toHaveText('Resolved')
  await expect(page.locator('summary')).toContainText(
    '2 comments · resolved by B. Sample, 2 Dec 2026, 14:05 UTC',
  )
  await expect(page.locator('.mc-card-folded')).toHaveText('Page 4 says 46%.')
  await expect(button(page, 'Reopen')).toBeHidden()
  await page.locator('summary').click()
  await button(page, 'Reopen').click()
  await settle(page, 'resolve', 'reopen')
  await expect(box(page)).toBeFocused()
  await expect(chip(page)).toHaveText('Open')
})

test('while a resolve or reopen is pending a second press does nothing; a rejected one says so, keeps focus, and Try again resolves', async ({
  page,
}) => {
  await mount(page)
  await button(page, 'Resolve').click()
  await expect(line(page)).toHaveClass(/mc-status-line-busy/)
  await expect(line(page)).toHaveText('Resolving the thread')
  await button(page, 'Resolve').click({ force: true })
  await box(page).fill(text)
  await button(page, 'Reply and resolve').click({ force: true })
  expect(await calls(page)).toEqual([['resolve']])
  await settle(page, 'reject', 'resolve')
  await expect(page.getByRole('alert')).toHaveText(
    'Not resolved. The thread is still open.',
  )
  await expect(box(page)).toHaveValue(text)
  await button(page, 'Try again').click()
  expect(await calls(page)).toEqual([['resolve'], ['resolve']])
  await settle(page, 'resolve', 'resolve')
  await expect(page.locator('summary')).toBeFocused()

  await page.locator('summary').click()
  await button(page, 'Reopen').click()
  await button(page, 'Reopen').click({ force: true })
  // The element focused, as the busy Reopen changes its attributes.
  await page.evaluate(() => {
    ;(window as unknown as { was: Element | null }).was = document.activeElement
  })
  await settle(page, 'reject', 'reopen')
  await expect(chip(page)).toHaveText('Resolved')
  expect(
    await page.evaluate(
      () =>
        document.activeElement ===
        (window as unknown as { was: Element | null }).was,
    ),
  ).toBe(true)
  await button(page, 'Reopen').click()
  expect(await calls(page)).toEqual([
    ['resolve'],
    ['resolve'],
    ['reopen'],
    ['reopen'],
  ])
})

test('the button whose press began a send is aria-busy until it settles, the others not', async ({
  page,
}) => {
  const busy = (name: string) =>
    button(page, name).evaluate((el) => el.getAttribute('aria-busy'))
  await mount(page)
  await box(page).fill(text)
  await button(page, 'Reply').click()
  await expect(button(page, 'Reply')).toHaveAttribute('aria-busy', 'true')
  expect(await busy('Reply and resolve')).toBeNull()
  await settle(page, 'resolve')
  await expect(button(page, 'Reply')).not.toHaveAttribute('aria-busy')

  // Reply and resolve stays busy through both of its sends, its words
  // turning to Resolve as the reply leaves the box.
  await box(page).fill(text)
  await button(page, 'Reply and resolve').click()
  await expect(button(page, 'Reply and resolve')).toHaveAttribute(
    'aria-busy',
    'true',
  )
  expect(await busy('Reply')).toBeNull()
  await settle(page, 'resolve')
  await expect.poll(() => calls(page)).toContainEqual(['resolve'])
  await expect(button(page, 'Resolve')).toHaveAttribute('aria-busy', 'true')
  await settle(page, 'resolve', 'resolve')

  await page.locator('summary').click()
  await button(page, 'Reopen').click()
  await expect(button(page, 'Reopen')).toHaveAttribute('aria-busy', 'true')
  await settle(page, 'reject', 'reopen')
  await expect(button(page, 'Reopen')).not.toHaveAttribute('aria-busy')
})

test('after Reply and resolve fails to resolve, the line says it is not resolved, not that the reply was sent', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill(text)
  await button(page, 'Reply and resolve').click()
  await settle(page, 'resolve')
  await expect.poll(() => calls(page)).toEqual([['reply', text], ['resolve']])
  await settle(page, 'reject', 'resolve')
  await expect(page.getByRole('alert')).toHaveText(
    'Not resolved. The thread is still open.',
  )
  await expect(line(page)).not.toContainText('Reply sent')
  await expect(box(page)).toHaveValue('')
  await expect(box(page)).not.toBeFocused()
})

test('each author is set medium, not bold: bold is kept for one or two things per view', async ({
  page,
}) => {
  await mount(page)
  const weights = await page
    .locator('.mc-actor-name')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).fontWeight))
  expect(weights.length).toBeGreaterThan(1)
  expect(new Set(weights)).toEqual(new Set(['500']))
})

test('every word is a Label prop', async ({ page }) => {
  await page.evaluate(
    ({ comments, example }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(ui.CommentThread, {
          about: 'La dose',
          level: 2,
          comments,
          me: example,
          onReply: () => {},
          onResolve: () => {},
          replyLabel: 'Répondre',
          resolveLabel: 'Résoudre',
          yourReplyLabel: 'Votre réponse',
          emptyReplyLabel: 'Écrivez d’abord une réponse.',
        }),
      )
    },
    { comments, example },
  )
  await button(page, 'Répondre').click()
  const field = page.getByRole('textbox', { name: 'Votre réponse' })
  await expect(field).toHaveAccessibleDescription(
    'Écrivez d’abord une réponse.',
  )
  await expect(button(page, 'Résoudre')).toBeVisible()
})

test('resolved, with no script, it opens by click or keyboard to its comments and Reopen', async ({
  page,
}) => {
  await page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML = html
    },
    renderToString(
      createElement(CommentThread, {
        about: 'The dose',
        level: 2,
        comments,
        resolved,
        onReopen: () => {},
      }),
    ),
  )
  const summary = page.locator('summary')
  await expect(summary).toContainText('Resolved')
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeHidden()
  await summary.click()
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeVisible()
  await expect(button(page, 'Reopen')).toBeVisible()
  await summary.click()
  await expect(button(page, 'Reopen')).toBeHidden()
  await summary.focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Reopen')).toBeVisible()
})

test('resolved with defaultOpen it is unfolded at first; without it, folded', async ({
  page,
}) => {
  const render = (defaultOpen?: boolean) =>
    page.evaluate(
      ({ comments, resolved, defaultOpen }) => {
        const { ui, h, mount } = window.harness
        return mount(
          h(ui.CommentThread, {
            about: 'The dose',
            level: 2,
            comments,
            resolved,
            defaultOpen,
            onReopen: () => {},
          }),
        )
      },
      { comments, resolved, defaultOpen },
    )
  await render(true)
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeVisible()
  await expect(button(page, 'Reopen')).toBeVisible()
  await axe(page, 'open by default')
  await page.setViewportSize({ width: 375, height: 812 })
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(scroll).toBeLessThanOrEqual(client)
  await page.locator('summary').click()
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeHidden()
  await render(true)
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeHidden()
  await render()
  await expect(
    page.locator('.mc-history').getByText('Page 4 says 46%.'),
  ).toBeHidden()
})

test('a link to its id outlines it at 3:1 on the ground, with no transition under reduced motion', async ({
  page,
}) => {
  await mount(page)
  const thread = page.locator('#dose')
  await page.getByRole('link', { name: 'Go to the thread' }).click()
  await expect(thread).toHaveCSS('outline-style', 'solid')
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const [outline, accent, ground] = await drawn(thread, [
      'outline-color',
      'var(--mc-ink-accent)',
      'var(--mc-ground)',
    ])
    expect(outline, scheme).toEqual(accent)
    expect(contrast(outline!, ground!), scheme).toBeGreaterThanOrEqual(3)
  }
  await expect(thread).not.toHaveCSS('transition-duration', '0s')
  await page.evaluate(() => document.documentElement.classList.add('still'))
  await expect(thread).toHaveCSS('transition-duration', '0s')
  await page.evaluate(() => document.documentElement.classList.remove('still'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(thread).toHaveCSS('transition-duration', '0s')
})

test('by keyboard alone Tab reaches the reply box, Resolve and Reply, in that order, all in one row', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to buttons and links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await page.getByRole('link', { name: 'Go to the thread' }).focus()
  await page.locator('summary').focus()
  for (const target of [
    box(page),
    button(page, 'Resolve'),
    button(page, 'Reply'),
  ]) {
    await page.keyboard.press(tab)
    await expect(target).toBeFocused()
  }
  const row = page.locator('.mc-card-actions')
  expect(
    await row.evaluate((el) =>
      [...el.children].map((child) => child.className.split(' ').at(-1)),
    ),
  ).toEqual(['mc-button-secondary', 'mc-status-line-idle', 'mc-button-primary'])
  await expect(button(page, 'Reply')).toHaveAttribute('type', 'submit')
})

test('while a reply sends it waits dimmed at the list’s end, and the sent one rises in', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill(text)
  await button(page, 'Reply').click()
  const waiting = page.locator('.mc-history-pending')
  await expect(waiting).toContainText(`A. Example Sending${text}`)
  await expect(waiting.locator('.mc-history-detail')).toHaveCSS(
    'opacity',
    '0.6',
  )
  expect(
    await page
      .locator('.mc-history > li')
      .last()
      .evaluate((el) => el.classList.contains('mc-history-pending')),
  ).toBe(true)
  await settle(page, 'reject')
  await expect(waiting).toHaveCount(0)
  await expect(box(page)).toHaveValue(text)
})

test('a reply sent quicker than the wait never draws the waiting row', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill(text)
  // Run in the page, so the send settles well inside --mc-delay-wait.
  const seen = await page.evaluate(async () => {
    let seen = false
    const watch = new MutationObserver(() => {
      seen ||= document.querySelector('.mc-history-pending') !== null
    })
    watch.observe(document.body, { subtree: true, childList: true })
    const reply = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Reply',
    )!
    reply.click()
    await new Promise((resolve) => setTimeout(resolve, 50))
    const call = window.calls.filter(([n]) => n === 'reply').at(-1)!
    ;(call[3] as (e: Error) => void)(new Error('The connection dropped.'))
    await new Promise((resolve) => setTimeout(resolve, 400))
    watch.disconnect()
    return seen
  })
  expect(seen).toBe(false)
  await expect(box(page)).toHaveValue(text)
})

test('with text, Resolve’s words cross-fade to Reply and resolve in a box as wide as both; resolving blurs the chip through, a fade under reduced motion and at once after a key', async ({
  page,
}) => {
  await mount(page)
  await slow(page)
  const resolve = button(page, 'Resolve')
  const wide = await resolve.evaluate((el) => el.getBoundingClientRect().width)
  await box(page).fill(text)
  const both = button(page, 'Reply and resolve')
  expect(await both.evaluate((el) => el.getBoundingClientRect().width)).toBe(
    wide,
  )
  await stops(page, async () => {
    await box(page).fill(text + ' ')
    await box(page).fill('')
    await expectFadeOnly(resolve.locator('.mc-swap'))
    await box(page).fill(text)
  })
  await box(page).fill('')
  await button(page, 'Resolve').click()
  await settle(page, 'resolve', 'resolve')
  await expect(chip(page)).toHaveText('Resolved')
  const status = page.locator('.mc-card-status .mc-swap')
  await expect(status).toHaveClass(/mc-swap-blur/)
  await page.locator('summary').click()
  await stops(page, async () => {
    await button(page, 'Reopen').click()
    await settle(page, 'resolve', 'reopen')
    await expectFadeOnly(status)
    await button(page, 'Resolve').click()
    await settle(page, 'resolve', 'resolve')
    await page.locator('summary').click()
  })
  await page.evaluate(() => (document.documentElement.dataset.mcInput = 'key'))
  await button(page, 'Reopen').click()
  await settle(page, 'resolve', 'reopen')
  await expectInstant(status)
  await page.evaluate(() => delete document.documentElement.dataset.mcInput)
})

const axe = async (page: Page, state: string) => {
  if (!runsAxe(page)) return
  // A fold just opened is read once its content has risen in.
  await landed(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations, `${state}, ${scheme}`).toEqual([])
  }
}

test(
  'axe finds nothing open, failed, and resolved folded and unfolded, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    await axe(page, 'open')
    await box(page).fill(text)
    await button(page, 'Reply').click()
    await settle(page, 'reject')
    await expect(page.getByRole('alert')).not.toBeEmpty()
    await axe(page, 'failed')
    await mount(page, { isResolved: true })
    await axe(page, 'folded')
    await page.locator('summary').click()
    await expect(button(page, 'Reopen')).toBeVisible()
    await axe(page, 'unfolded')
  },
)
