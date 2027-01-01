import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import { drawn } from './rules/contrast'
import { expectFadeOnly, expectInstant, slow, stops } from './rules/motion'
import { focusByKeyboard } from './rules/ring'

const SUGGESTIONS = ['One', 'Two', 'Three', 'Four']

/** A ChatPane named "Agent", 30rem tall, over a thread and `lines` more
 *  agent messages, whose sends and suggestions it records on window. */
const mount = (page: Page, lines = 0, folded?: boolean, working?: string) =>
  page.evaluate(
    ({ suggestions, lines, folded, working }) => {
      const { ui, h, mount } = window.harness
      const w = window as unknown as { sent: string[]; suggested: string[] }
      w.sent = []
      w.suggested = []
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Survey'),
          folded === undefined ? null : h('button', null, 'Outside'),
          h(
            'div',
            { style: { height: '30rem' } },
            h(ui.ChatPane, {
              title: 'Agent',
              folded,
              working,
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
                h(ui.ChatBlock, {
                  key: 5,
                  edge: 'confirmed',
                  id: 'run-1',
                  label: 'Run 1',
                  children: 'Done.',
                }),
                ...Array.from({ length: lines }, (_, i) =>
                  h(ui.ChatMessage, {
                    key: `line ${i}`,
                    from: 'agent',
                    children: `line ${i}`,
                  }),
                ),
              ],
            }),
          ),
        ),
      )
    },
    { suggestions: SUGGESTIONS, lines, folded, working },
  )

const composer = (page: Page) =>
  page.getByRole('textbox', { name: 'Message the agent' })
const rail = (page: Page) =>
  page.getByRole('button', { name: 'Agent', exact: true })

const gap = (page: Page) =>
  page
    .getByRole('log')
    .evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)

/** Scrolls the thread to its start, once the scroll has been heard. It waits
 *  two frames first, by which the thread has heard the scrolls its follows
 *  made and its observers have reported: a scroll up before then joins a
 *  follow's in one event, or is undone by a follow the observers make, either
 *  of which reads as never having left the foot. */
const scrollToTop = (page: Page) =>
  page.getByRole('log').evaluate(
    (el) =>
      new Promise<void>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            el.addEventListener('scroll', () => done(), { once: true })
            el.scrollTop = 0
          }),
        ),
      ),
  )

test.beforeEach(async ({ page }) => {
  await mount(page)
})

test('the thread is a polite log', async ({ page }) => {
  const log = page.getByRole('log')
  await expect(log).toHaveAttribute('aria-live', 'polite')
  await expect(log).toContainText('Grade 2+ toxicity.')
})

test('an entry that arrives after the thread rises in, under reduced motion by a fade alone; the entries a thread mounts or unfolds with are still', async ({
  page,
}) => {
  const rising = page.locator('[role=log] .mc-rise')
  await expect(page.locator('[role=log] > *')).toHaveCount(5)
  await expect(rising).toHaveCount(0)
  await mount(page, 1)
  await expect(rising).toHaveText('line 0')
  expect(
    await rising.evaluate((el) => getComputedStyle(el).animationName),
  ).toBe('mc-rise-in')
  let lines = 1
  await stops(page, async () => {
    const undo = await slow(page, '[role=log]')
    await mount(page, ++lines)
    await expectFadeOnly(rising.last())
    await undo()
  })
  await page.getByRole('button', { name: 'Fold Agent' }).click()
  await rail(page).click()
  await expect(page.locator('[role=log] > *')).toHaveCount(5 + lines)
  await expect(rising).toHaveCount(0)
})

test('only an entry mounting at the foot rises: earlier history mounting above and an entry mounting again under a new key are still', async ({
  page,
}) => {
  /** A ChatPane over an agent message per key, in order. */
  const thread = (keys: string[]) =>
    page.evaluate((keys) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'div',
          { style: { height: '30rem' } },
          h(ui.ChatPane, {
            title: 'Agent',
            onSend: () => {},
            children: keys.map((key) =>
              h(ui.ChatMessage, { key, from: 'agent', children: key }),
            ),
          }),
        ),
      )
    }, keys)
  const rising = page.locator('[role=log] .mc-rise')
  await thread(['c', 'd'])
  await thread(['a', 'b', 'c', 'd'])
  await expect(page.locator('[role=log] > *')).toHaveCount(4)
  await expect(rising).toHaveCount(0)
  await thread(['a', 'b', 'c2', 'd'])
  await expect(page.locator('[role=log] > *')).toHaveText(['a', 'b', 'c2', 'd'])
  await expect(rising).toHaveCount(0)
  await thread(['a', 'b', 'c2', 'd', 'e', 'f'])
  await expect(rising).toHaveText(['e', 'f'])
})

test('a fold and an unfold each fade in what arrives and move nothing, and land at once after a key; the first paint is still', async ({
  page,
}) => {
  const fold = page.getByRole('button', { name: 'Fold Agent' })
  const parts = page.locator('.mc-chat-header, .mc-chat-body')
  const arrives = page.locator('.mc-chat-arrives')
  await expect(arrives).toHaveCount(0)
  await composer(page).fill('typing')
  await expect(arrives).toHaveCount(0)
  await stops(page, async () => {
    await fold.click()
    await expectFadeOnly(rail(page))
    await expect(rail(page)).toHaveClass(/mc-chat-arrives/)
    await rail(page).click()
    await expectFadeOnly(parts)
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await fold.focus()
  await page.keyboard.press('Enter')
  await expectInstant(rail(page))
  await rail(page).focus()
  await page.keyboard.press('Enter')
  await expectInstant(parts)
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

test('the fold button and the rail button say whether the body is open', async ({
  page,
}) => {
  const fold = page.getByRole('button', { name: 'Fold Agent' })
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  const body = await fold.getAttribute('aria-controls')
  await expect(page.locator(`[id="${body}"]`)).toContainText(
    'Grade 2+ toxicity.',
  )
  await fold.click()
  await expect(rail(page)).toHaveAttribute('aria-expanded', 'false')
})

test('a fold set from outside leaves focus where it was', async ({ page }) => {
  await mount(page, 0, true)
  await page.getByRole('button', { name: 'Outside' }).focus()
  await mount(page, 0, false)
  await expect(composer(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Outside' })).toBeFocused()
  await mount(page, 0, true)
  await expect(rail(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Outside' })).toBeFocused()
})

test('a growing composer keeps the newest entry in view while following', async ({
  page,
}) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await composer(page).fill('a\nb\nc\nd\ne\nf')
  await expect.poll(() => gap(page)).toBeLessThan(2)
})

test('a scroll heard after the thread shrinks keeps it following', async ({
  page,
}) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await page.getByRole('log').evaluate((el) => {
    el.closest<HTMLElement>('.mc-chat-pane')!.parentElement!.style.height =
      '20rem'
    el.dispatchEvent(new Event('scroll'))
  })
  await expect.poll(() => gap(page)).toBeLessThan(2)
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
  await expect(composer(page)).toBeFocused()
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
  for (let i = 0; i < 12; i++) await add(`line ${i}`)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await add('late')
  expect(await gap(page)).toBeGreaterThan(100)
})

test('the thread keeps its place across a fold: where the reader left it, or the foot', async ({
  page,
}) => {
  await mount(page, 20)
  const refold = async () => {
    await page.getByRole('button', { name: 'Fold Agent' }).click()
    await rail(page).click()
  }
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await refold()
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await refold()
  await expect
    .poll(() => page.getByRole('log').evaluate((el) => el.scrollTop))
    .toBe(0)
})

const add = (page: Page, text: string) =>
  page.evaluate((text) => {
    const p = document.createElement('p')
    p.textContent = text
    p.style.height = '40px'
    document.querySelector('[role=log]')!.append(p)
  }, text)
const pill = (page: Page) => page.getByRole('button', { name: 'New message' })
const top = (page: Page) => page.getByRole('log').evaluate((el) => el.scrollTop)

test('a send from higher up leaves the sent message at the foot', async ({
  page,
}) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await composer(page).fill('mine')
  await composer(page).press('Enter')
  await add(page, 'mine')
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await expect(pill(page)).toHaveCount(0)
})

test('an entry at the foot scrolls into view with no pill', async ({
  page,
}) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await add(page, 'late')
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await expect(pill(page)).toHaveCount(0)
})

test('an entry while scrolled up shows the pill and leaves the thread; the pill brings the newest into view', async ({
  page,
}) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await add(page, 'late')
  await expect(pill(page)).toBeVisible()
  expect(await top(page)).toBe(0)
  await pill(page).click()
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await expect(pill(page)).toHaveCount(0)
})

test('scrolling to the foot by hand removes the pill', async ({ page }) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await add(page, 'late')
  await expect(pill(page)).toBeVisible()
  await page.getByRole('log').evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect(pill(page)).toHaveCount(0)
})

/** Mounts 20 lines that arrive after the thread did, and waits for each to
 *  finish rising. */
const arrived = async (page: Page) => {
  await mount(page, 20)
  await expect(page.locator('[role=log] .mc-rise')).toHaveCount(20)
  await expect
    .poll(() =>
      page
        .getByRole('log')
        .evaluate((el) => el.getAnimations({ subtree: true }).length),
    )
    .toBe(0)
  await expect.poll(() => gap(page)).toBeLessThan(2)
}

/** Grows the thread's third entry by 400px through a stylesheet in the head,
 *  a change outside anything the thread's mutation observer watches. */
const growsFromHead = (page: Page) =>
  page.evaluate(() => {
    const style = document.createElement('style')
    style.textContent = '[role=log] > :nth-child(3) { min-height: 400px }'
    document.head.append(style)
  })

const frames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  )

test('a following thread stays at its foot when an entry grows through a stylesheet', async ({
  page,
}) => {
  await arrived(page)
  await page.getByRole('log').evaluate((el) => {
    const w = window as unknown as { left: number }
    w.left = 0
    el.addEventListener('scroll', () => {
      if (el.scrollHeight - el.scrollTop - el.clientHeight > 24) w.left++
    })
  })
  await growsFromHead(page)
  await frames(page)
  expect(await gap(page)).toBeLessThanOrEqual(24)
  expect(
    await page.evaluate(() => (window as never as { left: number }).left),
  ).toBe(0)
})

test('a thread scrolled up over risen entries keeps the first in view where it was when an earlier entry grows', async ({
  page,
}) => {
  await arrived(page)
  await scrollToTop(page)
  const log = page.getByRole('log')
  await log.evaluate((el) => (el.scrollTop = 1200))
  await frames(page)
  const first = () =>
    log.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const entry = [...el.children].find(
        (c) => c.getBoundingClientRect().bottom > box.top + 1,
      )!
      return [
        [...el.children].indexOf(entry),
        entry.getBoundingClientRect().top - box.top,
      ]
    })
  const [index, before] = (await first())!
  expect(index).toBeGreaterThan(5)
  await growsFromHead(page)
  await frames(page)
  const [same, after] = (await first())!
  expect(same).toBe(index)
  expect(Math.abs(after! - before!)).toBeLessThanOrEqual(1)
})

const LAST = '.mc-chat-agent:last-child'

const grows: Record<string, string> = {
  'a descendant is added': `const list = document.createElement('ul')
    list.style.height = '200px'
    document.querySelector('${LAST}').append(list)`,
  'a descendant grows': `document.querySelector('${LAST}').style.height = '300px'`,
  'a text change grows an entry': `document.querySelector('${LAST}').firstChild.nodeValue = 'word '.repeat(600)`,
}

for (const [name, change] of Object.entries(grows))
  test(`the pill shows when ${name} out of sight`, async ({ page }) => {
    await mount(page, 20)
    await expect.poll(() => gap(page)).toBeLessThan(2)
    await scrollToTop(page)
    await page.evaluate(change)
    await expect(pill(page)).toBeVisible()
  })

test('the pill clears when a resize leaves no overflow', async ({ page }) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await add(page, 'late')
  await expect(pill(page)).toBeVisible()
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('main > div')!.style.height = '4000px'
  })
  await expect(pill(page)).toHaveCount(0)
})

test('the composer labels the return key send', async ({ page }) => {
  await expect(composer(page)).toHaveAttribute('enterkeyhint', 'send')
})

test('a click on Send leaves focus in the composer', async ({ page }) => {
  await composer(page).fill('hello')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(composer(page)).toBeFocused()
})

test('the pill floats 12px above the thread foot, centred, fully rounded', async ({
  page,
}) => {
  await mount(page, 20)
  await expect.poll(() => gap(page)).toBeLessThan(2)
  await scrollToTop(page)
  await add(page, 'late')
  const box = (await pill(page).boundingBox())!
  const log = (await page.getByRole('log').boundingBox())!
  expect(Math.abs(log.y + log.height - 12 - (box.y + box.height))).toBeLessThan(
    2,
  )
  expect(
    Math.abs(log.x + log.width / 2 - (box.x + box.width / 2)),
  ).toBeLessThan(2)
  expect(
    await pill(page).evaluate((el) => getComputedStyle(el).borderRadius),
  ).toBe('999px')
})

test("the working line is a polite status holding the caller's words, and its dots stand still under reduced motion", async ({
  page,
}) => {
  await mount(page, 0, undefined, 'Agent is reading your message')
  const status = page.getByRole('status')
  await expect(status).toHaveAttribute('aria-live', 'polite')
  await expect(status).toHaveText('Agent is reading your message')
  const dot = page.locator('.mc-chat-dots span').first()
  const anim = () => dot.evaluate((el) => getComputedStyle(el).animationName)
  expect(await anim()).not.toBe('none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await anim()).toBe('none')
  await mount(page)
  await expect(page.locator('.mc-chat-dots')).toHaveCount(0)
})

test('the working line holds its row, is drawn only past `--mc-delay-wait` and for at least 500ms, while its status says the words at once', async ({
  page,
}) => {
  const words = 'Agent is reading your message'
  const working = page.locator('.mc-chat-working')
  const height = () =>
    working.evaluate((el) => el.getBoundingClientRect().height)
  const idle = await height()
  expect(idle).toBeGreaterThan(30)
  // Each time the line is drawn or cleared, from the page's clock.
  await page.evaluate(() => {
    const line = document.querySelector('.mc-chat-working')!
    const w = window as unknown as { drawn: [boolean, number][] }
    w.drawn = []
    new MutationObserver(() =>
      w.drawn.push([line.hasAttribute('data-shown'), performance.now()]),
    ).observe(line, { attributeFilter: ['data-shown'] })
  })
  const now = () => page.evaluate(() => performance.now())
  const before = await now()
  await mount(page, 0, undefined, words)
  await expect(page.getByRole('status')).toHaveText(words)
  expect(await working.getAttribute('data-shown')).toBeNull()
  await expect(working).toHaveAttribute('data-shown')
  await expect(working).toHaveText(words)
  expect(await height()).toBe(idle)
  await mount(page)
  await expect(page.getByRole('status')).toHaveText('')
  await expect(working).not.toHaveAttribute('data-shown')
  await expect(working).toHaveText('')
  expect(await height()).toBe(idle)
  const drawn = await page.evaluate(
    () => (window as unknown as { drawn: [boolean, number][] }).drawn,
  )
  expect(drawn.map(([on]) => on)).toEqual([true, false])
  const [[, shown], [, cleared]] = drawn as [
    [boolean, number],
    [boolean, number],
  ]
  expect(shown - before).toBeGreaterThanOrEqual(300)
  expect(cleared - shown).toBeGreaterThanOrEqual(499)
})

test('the Send button sends the text and clears it, and sends nothing when blank', async ({
  page,
}) => {
  const send = page.getByRole('button', { name: 'Send', exact: true })
  const sent = () =>
    page.evaluate(() => (window as never as { sent: string[] }).sent)
  await send.click()
  expect(await sent()).toEqual([])
  await composer(page).fill('  ')
  await send.click()
  expect(await sent()).toEqual([])
  await composer(page).fill('hello')
  await send.click()
  expect(await sent()).toEqual(['hello'])
  await expect(composer(page)).toHaveValue('')
})

test('a ChatBlock draws a confirmed edge, and one with an id takes focus and is named by its label', async ({
  page,
}) => {
  const block = page.getByRole('group', { name: 'Run 1' })
  await block.focus()
  await expect(block).toBeFocused()
  expect(await block.getAttribute('id')).toBe('run-1')
  const edge = (el: Element) => getComputedStyle(el).borderInlineStartColor
  const confirmed = await block.evaluate(edge)
  const agent = await page.locator('.mc-chat-block-agent').evaluate(edge)
  expect(confirmed).not.toBe(agent)
})

test("a ChatBlock rings in the agent's colour for the keyboard, and not for a click", async ({
  page,
}) => {
  const block = page.getByRole('group', { name: 'Run 1' })
  await block.click()
  await expect(block).toHaveCSS('outline-style', 'none')
  await block.blur()
  await focusByKeyboard(block)
  await expect(block).toHaveCSS('outline-style', 'solid')
  const [ring, agent] = await drawn(block, ['outline-color', 'var(--mc-agent)'])
  expect(ring).toEqual(agent)
})

for (const scheme of ['light', 'dark'] as const) {
  test(
    `axe finds nothing, ${scheme}, unfolded and folded`,
    { tag: '@chromium-only' },
    async ({ page }) => {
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
    },
  )
}
