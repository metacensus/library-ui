import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import {
  CommentThread,
  type PersonActor,
  type ThreadComment,
} from '@metacensus/library-ui'
import { contrast, drawn } from './rules/contrast'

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

/** Mounts a thread with every callback, logged to `window.calls`; a reply's
 *  promise waits for `settle`, and resolving or reopening mounts it again. */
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
              onResolve: () => {
                window.calls.push(['resolve'])
                return render(true)
              },
              onReopen: () => {
                window.calls.push(['reopen'])
                return render(false)
              },
            }),
          ),
        )
      return render(isResolved)
    },
    { comments, example, resolved, isResolved },
  )

const calls = (page: Page) =>
  page.evaluate(() => window.calls.map((call) => call.slice(0, 2)))

/** Settles the latest reply's promise. */
const settle = (page: Page, outcome: 'resolve' | 'reject') =>
  page.evaluate((outcome) => {
    const call = window.calls.filter(([name]) => name === 'reply').at(-1)!
    const settle = call[outcome === 'resolve' ? 2 : 3] as (e?: Error) => void
    settle(new Error('The connection dropped.'))
  }, outcome)

const box = (page: Page) => page.getByRole('textbox', { name: 'Your reply' })
const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
const line = (page: Page) => page.locator('.mc-status-line')

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('open, it says Open and has a labelled reply box; with no callbacks it has no form and no button', async ({
  page,
}) => {
  await mount(page)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('The dose')
  await expect(page.locator('.mc-status-chip')).toHaveText('Open')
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
  await expect(page.getByText('Page 4 says 46%.')).toBeVisible()
  await expect(page.locator('form, button, textarea')).toHaveCount(0)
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
  await button(page, 'Reply').click()
  await button(page, 'Reply and resolve').click()
  expect(await calls(page)).toEqual([['reply', text]])
  await settle(page, 'resolve')
  await expect(line(page)).toHaveClass(/mc-status-line-done/)
  await expect(line(page)).toHaveText('Reply sent')
  await expect(box(page)).toHaveValue('')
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
  await expect(page.locator('summary')).toBeFocused()
  expect(await calls(page)).toEqual([['reply', text], ['resolve']])
  await expect(page.locator('.mc-status-chip')).toHaveText('Resolved')
  await expect(page.locator('summary')).toContainText(
    'Resolved by B. Sample, 2 Dec 2026, 14:05 UTC',
  )
  await expect(button(page, 'Reopen')).toBeHidden()
  await page.locator('summary').click()
  await button(page, 'Reopen').click()
  await expect(box(page)).toBeFocused()
  await expect(page.locator('.mc-status-chip')).toHaveText('Open')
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
  await expect(page.getByText('Page 4 says 46%.')).toBeHidden()
  await summary.click()
  await expect(page.getByText('Page 4 says 46%.')).toBeVisible()
  await expect(button(page, 'Reopen')).toBeVisible()
  await summary.click()
  await expect(button(page, 'Reopen')).toBeHidden()
  await summary.focus()
  await page.keyboard.press('Enter')
  await expect(button(page, 'Reopen')).toBeVisible()
})

test('a link to its id outlines it at 3:1 on the ground, with no transition under still', async ({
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
})

test('by keyboard alone Tab reaches the reply box, Reply and Resolve, in that order', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to buttons and links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await page.getByRole('link', { name: 'Go to the thread' }).focus()
  for (const target of [
    box(page),
    button(page, 'Reply'),
    button(page, 'Resolve'),
  ]) {
    await page.keyboard.press(tab)
    await expect(target).toBeFocused()
  }
})

const axe = async (page: Page, state: string) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
    expect(violations, `${state}, ${scheme}`).toEqual([])
  }
}

test('axe finds nothing open, failed, and resolved folded and unfolded, in light and dark', async ({
  page,
}) => {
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
})
