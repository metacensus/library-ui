import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './shared'
import {
  expectFadeOnly,
  expectInstant,
  hold,
  landed,
  release,
  stops,
} from './rules/motion'
import { runsAxe } from './review-desk'
import { paste } from './paste'
import { compose, end, orders } from './ime'

/** Mounts a SearchInput with `props`, between two stops, its `onChange` logged
 *  to `window.calls`, with the page's time of each report after `stamped`. */
const mount = (
  page: Page,
  props: object = { label: 'Filter' },
  stamped = false,
) =>
  page.evaluate(
    ([props, stamped]) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Search'),
          h('a', { href: '#' }, 'Before'),
          h(ui.SearchInput, {
            ...(props as { label: string }),
            onChange: (v: string) =>
              calls.push(stamped ? [v, performance.now()] : [v]),
          }),
          h('a', { href: '#' }, 'After'),
        ),
      )
    },
    [props, stamped] as const,
  )

const box = (page: Page) => page.getByRole('searchbox')
const clear = (page: Page) => page.getByRole('button', { name: 'Clear search' })
const calls = (page: Page) => page.evaluate(() => window.calls)

test('the input is a searchbox named by its label, or by aria-label', async ({
  page,
}) => {
  await mount(page)
  await expect(page.getByRole('searchbox', { name: 'Filter' })).toBeVisible()
  await mount(page, { 'aria-label': 'Filter rows' })
  await expect(
    page.getByRole('searchbox', { name: 'Filter rows' }),
  ).toBeVisible()
  await expect(page.locator('label')).toHaveCount(0)
})

test('typing reports each value', async ({ page }) => {
  await mount(page)
  await box(page).pressSequentially('ab')
  expect(await calls(page)).toEqual([['a'], ['ab']])
})

test('the clear button shows only with text, and a click clears once and keeps focus in the input', async ({
  page,
}) => {
  await mount(page)
  await expect(clear(page)).toHaveCount(0)
  await box(page).pressSequentially('ab')
  await clear(page).click()
  await expect(box(page)).toHaveValue('')
  await expect(box(page)).toBeFocused()
  await expect(clear(page)).toHaveCount(0)
  expect(await calls(page)).toEqual([['a'], ['ab'], ['']])
})

test('Escape clears once, and does nothing in an empty input', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', defaultValue: 'ab' })
  await box(page).focus()
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveValue('')
  await page.keyboard.press('Escape')
  expect(await calls(page)).toEqual([['']])
})

test('in an open Dialog, the clear button keeps its name, the first Escape clears and the second closes it', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    return mount(
      h(
        ui.Dialog,
        {
          open: true,
          title: 'Rows',
          onClose: () => window.calls.push(['close']),
        },
        h(ui.SearchInput, { label: 'Filter', defaultValue: 'ab' }),
      ),
    )
  })
  // A Tooltip cannot show above the Dialog's top layer, so the name is all.
  await expect(clear(page)).toHaveAccessibleName('Clear search')
  await box(page).focus()
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveValue('')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect.poll(() => calls(page)).toEqual([['close']])
})

test('a clearing Escape stops at the input; in an empty input it reaches the ancestors', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    return mount(
      h(
        'div',
        {
          onKeyDown: (e: { key: string; preventDefault: () => void }) =>
            calls.push(['ancestor', e.key]),
        },
        h(ui.SearchInput, {
          label: 'Filter',
          defaultValue: 'ab',
          onChange: (v: string) => calls.push([v]),
        }),
      ),
    )
  })
  await box(page).focus()
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveValue('')
  expect(await calls(page)).toEqual([['']])
  await page.keyboard.press('Escape')
  expect(await calls(page)).toEqual([[''], ['ancestor', 'Escape']])
})

test('Space on the clear button clears and returns focus to the input', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', defaultValue: 'ab' })
  await clear(page).focus()
  await page.keyboard.press('Space')
  await expect(box(page)).toHaveValue('')
  await expect(box(page)).toBeFocused()
  expect(await calls(page)).toEqual([['']])
})

test('controlled, a clear reports an empty value and the input shows the value it is given', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', value: 'x' })
  await clear(page).click()
  expect(await calls(page)).toEqual([['']])
  await expect(box(page)).toHaveValue('x')
})

for (const state of ['disabled', 'readOnly'])
  test(`${state}, it has no clear button`, async ({ page }) => {
    await mount(page, { label: 'Filter', defaultValue: 'ab', [state]: true })
    await expect(box(page)).toHaveValue('ab')
    await expect(clear(page)).toHaveCount(0)
  })

test('Tab goes from Before to the input, the clear button and After, and Enter on the button clears', async ({
  page,
  browserName,
}) => {
  await mount(page, { label: 'Filter', defaultValue: 'ab' })
  // WebKit tabs to buttons only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(box(page)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(clear(page)).toBeFocused()
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await clear(page).focus()
  await page.keyboard.press('Enter')
  await expect(box(page)).toHaveValue('')
  await expect(box(page)).toBeFocused()
  expect(await calls(page)).toEqual([['']])
})

test('controlled, it reports what is typed and shows only the value it is given', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', value: 'x' })
  await box(page).focus()
  await page.keyboard.press('End')
  await page.keyboard.type('b')
  expect(await calls(page)).toEqual([['xb']])
  await expect(box(page)).toHaveValue('x')
})

test('the clear button draws a 24px icon and is hit across 44px', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', defaultValue: 'x' })
  // It grows in, so it is measured once it has.
  await landed(page)
  const icon = (await clear(page).locator('.mc-icon').boundingBox())!
  expect([icon.width, icon.height]).toEqual([24, 24])
  const centre = { x: icon.x + icon.width / 2, y: icon.y + icon.height / 2 }
  // 21px out from the centre is past the drawn box and inside the hit area,
  // on every side, the inline end just past the input's own edge.
  for (const [dx, dy] of [
    [-21, 0],
    [21, 0],
    [0, -21],
    [0, 21],
  ] as const) {
    const hit = await page.evaluate(
      ({ x, y }) =>
        Boolean(document.elementFromPoint(x, y)?.closest('.mc-search-clear')),
      { x: centre.x + dx, y: centre.y + dy },
    )
    expect(hit, `${dx}, ${dy}`).toBe(true)
  }
})

test('the engine draws no clear button of its own', async ({ page }) => {
  await mount(page, { label: 'Filter', defaultValue: 'ab' })
  // With the library's button hidden, the input's end half, past the text,
  // looks the same with text as without: no engine's own button is drawn.
  await page.addStyleTag({ content: '.mc-search-clear { display: none }' })
  await box(page).hover()
  await box(page).focus()
  const end = async () => {
    const b = (await box(page).boundingBox())!
    const clip = { ...b, x: b.x + b.width / 2, width: b.width / 2 }
    return page.screenshot({ clip })
  }
  const withText = await end()
  await box(page).fill('')
  expect(await end()).toEqual(withText)
})

test('the clear button shows its name as a Tooltip on focus and hover, named by it alone', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', defaultValue: 'ab' })
  const tooltip = page.locator('.mc-tooltip')
  await clear(page).focus()
  await expect(tooltip).toHaveText('Clear search')
  await expect(clear(page)).toHaveAccessibleDescription('')
  await clear(page).blur()
  await expect(tooltip).toBeHidden()
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  await clear(page).hover()
  await expect(tooltip).toHaveText('Clear search')
})

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth]
  })

test('with text, the focus ring shows on the input and the button, and axe passes with its tooltip shown in light and dark', async ({
  page,
  browserName,
}) => {
  await mount(page, { label: 'Filter', defaultValue: 'ab' })
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.evaluate(() => {
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
    })
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(tab)
    expect(await ring(page), scheme).toEqual(['solid', '2px'])
    await page.keyboard.press(tab)
    await expect(clear(page)).toBeFocused()
    expect(await ring(page), scheme).toEqual(['solid', '2px'])
    await expect(page.locator('.mc-tooltip')).toBeVisible()
    await landed(page)
    if (runsAxe(page))
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})

test('it asks for no capitals, corrections or autofill, and a caller can override', async ({
  page,
}) => {
  await mount(page)
  await expect(box(page)).toHaveAttribute('autocapitalize', 'none')
  await expect(box(page)).toHaveAttribute('autocorrect', 'off')
  await expect(box(page)).toHaveAttribute('autocomplete', 'off')
  await expect(box(page)).toHaveAttribute('enterkeyhint', 'search')
  await expect(box(page)).toHaveJSProperty('spellcheck', false)
  await mount(page, { label: 'Filter', autoCapitalize: 'words' })
  await expect(box(page)).toHaveAttribute('autocapitalize', 'words')
})

test('pasted text loses the spaces at its ends and typed spaces stay', async ({
  page,
}) => {
  await mount(page)
  await box(page).focus()
  await box(page).pressSequentially('a ')
  await paste(box(page), '  Smith 2021 ')
  await expect(box(page)).toHaveValue('a Smith 2021')
})

test('pasting spaced text over a selection of the same text leaves it once', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill('Smith')
  await box(page).selectText()
  await paste(box(page), '  Smith ')
  await expect(box(page)).toHaveValue('Smith')
})

test('a paste the maxLength cuts is applied once, and one into a full field adds nothing', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', maxLength: 5 })
  await box(page).fill('abc')
  await box(page).focus()
  await box(page).press('End')
  await paste(box(page), '  XYZ ')
  await expect(box(page)).toHaveValue('abcXY')
  await box(page).fill('abcde')
  await box(page).press('End')
  await paste(box(page), '  XY ')
  await expect(box(page)).toHaveValue('abcde')
})

test('a paste over a selection is cut to the room the selection frees', async ({
  page,
}) => {
  await mount(page, { label: 'Filter', maxLength: 5 })
  await box(page).fill('abcde')
  await box(page).evaluate((el: HTMLInputElement) => el.setSelectionRange(2, 4))
  await paste(box(page), '  XYZ ')
  await expect(box(page)).toHaveValue('abXYe')
})

test('a paste is never cut inside an emoji', async ({ page }) => {
  await mount(page, { label: 'Filter', maxLength: 5 })
  await box(page).fill('abcd')
  await box(page).press('End')
  await paste(box(page), '  😀 ')
  await expect(box(page)).toHaveValue('abcd')
})

test('where the engine leaves the field alone, the trimmed paste still lands once', async ({
  page,
}) => {
  await mount(page)
  await box(page).fill('ab')
  await box(page).press('End')
  await page.evaluate(() => {
    document.execCommand = () => false
  })
  try {
    await paste(box(page), '  X ')
    await expect(box(page)).toHaveValue('abX')
  } finally {
    // The stub shadows the document's own method, so deleting it restores that.
    await page.evaluate(
      () => delete (document as Partial<Document>).execCommand,
    )
  }
  expect((await calls(page)).filter(([v]) => v === 'abX')).toEqual([['abX']])
})

test('the search glyph blurs to a spinner while pending, and the clear button grows in, each only fading under reduced motion and landing at once after a key', async ({
  page,
}) => {
  const glyph = page.locator('.mc-search-glyph')
  await stops(page, async () => {
    await mount(page, { label: 'Filter' })
    await box(page).fill('')
    await landed(page)
    // Held as it starts, past the wait, so a slow runner reads the swap at
    // its start rather than after it ends.
    await hold(page)
    await mount(page, { label: 'Filter', pending: true })
    await expect(glyph.locator('.mc-search-spin')).toBeAttached()
    await expectFadeOnly(glyph)
    await release(page)
    // Held while it is read, so a slow runner reads the entrance before it
    // ends.
    const drawn = await page.addStyleTag({
      content: '.mc-search-clear { animation-duration: 10s !important }',
    })
    await box(page).pressSequentially('x')
    await expect(clear(page)).toBeVisible()
    await expectFadeOnly(clear(page))
    await drawn.evaluate((el) => (el as Element).remove())
    await landed(page)
    await mount(page, { label: 'Filter' })
    await landed(page)
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await box(page).fill('')
  await box(page).focus()
  await page.keyboard.press('y')
  await expectInstant(clear(page))
  await mount(page, { label: 'Filter', pending: true })
  // The spinner turns on past the wait; the swap to it lands at once.
  await expect(glyph.locator('.mc-search-spin')).toBeAttached()
  const swapping = await glyph.evaluate((el) =>
    el
      .getAnimations({ subtree: true })
      .filter((a) => (a as CSSAnimation).animationName !== 'mc-turn')
      .map((a) => Number(a.effect!.getComputedTiming().endTime))
      .filter((end) => end > 0),
  )
  expect(swapping).toEqual([])
})

test('the spinner shows only once pending outlasts `--mc-delay-wait`', async ({
  page,
}) => {
  /** Holds `pending` for `ms`, and returns when, from its start, the spinner
   *  first showed. */
  const spins = (ms: number) =>
    page.evaluate(async (ms) => {
      const { ui, h, mount } = window.harness
      const start = performance.now()
      let at: number | undefined
      const observer = new MutationObserver(() => {
        if (at === undefined && document.querySelector('.mc-search-spin'))
          at = performance.now() - start
      })
      observer.observe(document.body, { childList: true, subtree: true })
      const search = (pending: boolean) =>
        mount(h(ui.SearchInput, { label: 'Filter', pending }))
      await search(true)
      await new Promise((resolve) => setTimeout(resolve, ms))
      await search(false)
      await new Promise((resolve) => setTimeout(resolve, 700))
      observer.disconnect()
      return at
    }, ms)
  await mount(page)
  expect(await spins(100)).toBeUndefined()
  expect(await spins(800)).toBeGreaterThanOrEqual(295)
})

/** What each composition reports: its word once, or with a keystroke
 *  composition each update. The updates are whole texts. */
const compositions = {
  romaji: { steps: ['k', 'か'], commit: '漢字', said: ['漢字'] },
  'romaji without a Process keydown': {
    steps: ['k', 'か'],
    commit: '漢字',
    said: ['漢字'],
    process: false,
  },
  hangul: { steps: ['ㅎ', '하', '한'], commit: '한', said: ['한'] },
  pinyin: {
    steps: ['n', 'ni', 'ni h'],
    commit: '你好',
    said: ['你好'],
    process: false,
  },
}

for (const order of orders)
  for (const [name, { said, commit, ...composition }] of Object.entries(
    compositions,
  ))
    test(`a ${name} composition reports its chosen word once, the last input and compositionend in order ${order}`, async ({
      page,
    }) => {
      await mount(page)
      await box(page).focus()
      await compose(box(page), composition)
      await page.waitForTimeout(250)
      expect(await calls(page), 'nothing before the word').toEqual([])
      await expect(box(page)).not.toHaveValue('')
      await end(box(page), commit, order)
      await expect(box(page)).toHaveValue(commit)
      await page.waitForTimeout(250)
      expect(await calls(page)).toEqual(said.map((text) => [text]))
    })

/** Latin sequences typed on a composing keyboard, each update a keystroke. */
const latin = {
  'a word': ['h', 'he', 'hel', 'hello'],
  'a word with a backspace': ['h', 'he', 'hel', 'he', 'hel', 'hell', 'hello'],
  "a contraction's apostrophe": ['d', 'do', 'don', "don'", "don't"],
}

for (const order of orders)
  for (const [name, words] of Object.entries(latin))
    test(`${name} typed on a composing keyboard reports each update within a settle, the last input and compositionend in order ${order}`, async ({
      page,
    }) => {
      await mount(page, { label: 'Filter' }, true)
      await box(page).focus()
      // Each update is far enough from the next for its report to come between.
      const stamps = await compose(box(page), {
        steps: words,
        gap: 400,
        process: false,
      })
      await end(box(page), words.at(-1)!, order)
      await expect(box(page)).toHaveValue(words.at(-1)!)
      const reports = (await page.evaluate(() => window.calls)) as [
        string,
        number,
      ][]
      expect(reports.map(([text]) => text)).toEqual(words)
      // The last update ends with the composition and reports with it.
      for (const [i, [, at]] of reports.slice(0, -1).entries()) {
        // A timer does not fire early; the settle is 120 ms.
        expect(at - stamps[i]!, words[i]).toBeGreaterThanOrEqual(100)
        expect(at, words[i]).toBeLessThan(stamps[i + 1]!)
      }
    })

test("pinyin's apostrophe is a stated limit: its preedit reports like a keyboard's until the word ends", async ({
  page,
}) => {
  await mount(page)
  await box(page).focus()
  await compose(box(page), {
    steps: ['ni', "ni'h"],
    gap: 400,
    process: false,
  })
  await page.waitForTimeout(250)
  await end(box(page), '你好', 'input-then-end')
  expect(await calls(page)).toEqual([['ni'], ["ni'h"], ['你好']])
})

test('the input shows every fragment of a composition, and blur, which a composition that never ends needs, reports the text it holds', async ({
  page,
}) => {
  await mount(page)
  await box(page).focus()
  await compose(box(page), { steps: ['k', 'か', 'かん'], gap: 40 })
  await expect(box(page)).toHaveValue('かん')
  expect(await calls(page)).toEqual([])
  await box(page).blur()
  expect(await calls(page)).toEqual([['かん']])
})

test('typing after a composition reports each key, and the clear button clears it', async ({
  page,
}) => {
  await mount(page)
  await box(page).focus()
  await compose(box(page), { steps: ['k', 'か'] })
  await end(box(page), '漢字', 'input-then-end')
  await box(page).pressSequentially('a')
  await expect(box(page)).toHaveValue('漢字a')
  await clear(page).click()
  await expect(box(page)).toHaveValue('')
  await page.waitForTimeout(250)
  expect(await calls(page)).toEqual([['漢字'], ['漢字a'], ['']])
})

test('a controlled value that does not follow a fragment does not snap the composition back', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    return mount(
      h(ui.SearchInput, {
        label: 'Filter',
        value: '',
        onChange: (v: string) => calls.push([v]),
      }),
    )
  })
  await box(page).focus()
  await compose(box(page), { steps: ['k', 'か', 'かん'], gap: 40 })
  await page.waitForTimeout(250)
  await expect(box(page)).toHaveValue('かん')
})

test('a composition driven through the browser reports its chosen word once', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CDP drives Chromium only')
  await mount(page)
  await box(page).focus()
  const cdp = await page.context().newCDPSession(page)
  for (const text of ['k', 'か', 'かん'])
    await cdp.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    })
  await page.waitForTimeout(250)
  expect(await calls(page)).toEqual([])
  await cdp.send('Input.insertText', { text: '漢字' })
  await expect(box(page)).toHaveValue('漢字')
  await page.waitForTimeout(250)
  expect(await calls(page)).toEqual([['漢字']])
  await cdp.detach()
})
