import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Preview } from '@metacensus/library-ui'
import { expectFloats } from './rules/floats'
import { expectSurface, settled } from './rules/preview'

const details = 'Counts are drawn from the public tables.'

/** Mounts a Preview round a button, between two links; `described` gives the
 *  button a description of its own. */
const mount = (page: Page, described?: string) =>
  page.evaluate(
    ({ details, described }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'Preview'),
          h('a', { href: '#before' }, 'Before'),
          described && h('span', { id: 'own' }, described),
          h(ui.Preview, {
            details: h('p', null, details),
            className: 'probe',
            children: h(
              'button',
              {
                type: 'button',
                // A browser's own button colours are not the page's.
                style: {
                  color: 'var(--mc-ink)',
                  background: 'var(--mc-ground)',
                },
                'aria-describedby': described ? 'own' : undefined,
                onClick: () => window.calls.push(['press']),
              },
              'Show the counts',
            ),
          }),
          h('a', { href: '#after' }, 'After'),
          h(ui.Popover, { trigger: 'About', children: h('p', null, 'Hi') }),
        ),
      )
    },
    { details, described },
  )

const trigger = (page: Page) =>
  page.getByRole('button', { name: 'Show the counts' })
const preview = (page: Page) => page.locator('.mc-preview')

/** The milliseconds from `start` on the trigger to the preview appearing. */
const opensAfter = async (
  page: Page,
  start: 'pointerenter' | 'focus',
  act: () => Promise<unknown>,
) => {
  const watch = await page.evaluateHandle((start) => {
    let began: number | undefined
    document
      .querySelector('button')!
      .addEventListener(start, () => (began ??= performance.now()))
    const opened = new Promise<number>((resolve, reject) => {
      const observer = new MutationObserver(() => {
        if (!document.querySelector('.mc-preview')) return
        observer.disconnect()
        if (began === undefined) reject(new Error(`no ${start} on the button`))
        else resolve(performance.now() - began)
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    // eslint-disable-next-line no-restricted-syntax -- awaited after `act`, where the rejection fails the test
    opened.catch(() => {})
    return { opened }
  }, start)
  await act()
  return watch.evaluate(({ opened }) => opened)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('with no JavaScript it is the button alone, named by its own text', async ({
  page,
}) => {
  await page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML = `<main>${html}</main>`
    },
    renderToString(
      createElement(Preview, {
        details,
        children: createElement(
          'button',
          { type: 'button' },
          'Show the counts',
        ),
      }),
    ),
  )
  await expect(page.getByRole('button')).toHaveAccessibleName('Show the counts')
  await expect(page.locator('.mc-preview')).toHaveCount(0)
})

test('a hover opens it after its delay with the details, which describe the button while it is open, and crossing onto it keeps it open', async ({
  page,
}) => {
  await mount(page)
  await page.mouse.move(1, 1)
  const shown = await opensAfter(page, 'pointerenter', () =>
    trigger(page).hover(),
  )
  expect(shown).toBeGreaterThanOrEqual(590)
  await expect(preview(page)).toContainText(details)
  // React Aria ends the preview with a hidden Dismiss button.
  await expect(trigger(page)).toHaveAccessibleDescription(`${details} Dismiss`)
  await preview(page).hover()
  // Longer than the 200 ms React Aria waits before it closes.
  await page.waitForTimeout(600)
  await expect(preview(page)).toBeVisible()
  await page.mouse.move(1, 1)
  await expect(preview(page)).toBeHidden()
  await expect(trigger(page)).toHaveAccessibleDescription('')
})

test('keyboard focus opens it after its delay, Escape closes it keeping focus, Space still presses the button and Tab away closes it', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  const shown = await opensAfter(page, 'focus', () => page.keyboard.press(tab))
  await expect(trigger(page)).toBeFocused()
  expect(shown).toBeGreaterThanOrEqual(590)
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await page.keyboard.press('Space')
  expect(await page.evaluate(() => window.calls)).toEqual([['press']])
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab)
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press(tab)
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await expect(preview(page)).toBeHidden()
})

test('Escape on its trigger closes it while open, and reaches an ancestor unprevented while closed', async ({
  page,
  browserName,
}) => {
  await mount(page)
  // An ancestor that closes on an unhandled Escape, as a drawer does.
  await page.evaluate(() =>
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') window.calls.push(['escape', e.defaultPrevented])
    }),
  )
  // Clicked, and so never opened.
  await page.mouse.move(1, 1)
  await trigger(page).click()
  await page.mouse.move(1, 1)
  await expect(trigger(page)).toBeFocused()
  await expect(preview(page)).toHaveCount(0)
  await page.keyboard.press('Escape')
  // Opened from the keyboard: its Escape closes it and goes no further, and
  // the next one, with it closed, passes on.
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await page.keyboard.press('Escape')
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['press'],
    ['escape', false],
    ['escape', false],
  ])
})

test('a button with a description of its own keeps it, and the details follow it while the preview is open', async ({
  page,
}) => {
  await mount(page, 'Opens nothing.')
  await expect(trigger(page)).toHaveAccessibleDescription('Opens nothing.')
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(preview(page)).toBeVisible()
  await expect(trigger(page)).toHaveAccessibleDescription(
    `Opens nothing. ${details} Dismiss`,
  )
})

for (const scheme of ['light', 'dark'] as const)
  test(`its panel floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await page.mouse.move(1, 1)
    await trigger(page).hover()
    await expectFloats(preview(page), scheme)
  })

test(
  'axe passes with the preview open, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    await page.mouse.move(1, 1)
    await trigger(page).hover()
    await expect(preview(page)).toBeVisible()
    await settled(page)
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.evaluate(() => {
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
      })
      const { violations } = await new AxeBuilder({ page })
        .disableRules(['aria-dialog-name'])
        .analyze()
      expect(violations, scheme).toEqual([])
    }
  },
)

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test(`its panel is on the Popover surface with ${reducedMotion} motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion })
    await mount(page)
    await page.mouse.move(1, 1)
    await trigger(page).hover()
    await expectSurface(preview(page), reducedMotion === 'no-preference')
  })

test('opening a Popover closes it', async ({ page }) => {
  await mount(page)
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(preview(page)).toBeVisible()
  await page.getByRole('button', { name: 'About' }).focus()
  // The pointer stays on the button, so only the stack closes the preview.
  await page.keyboard.press('Enter')
  await expect(page.locator('.mc-popover-surface')).toHaveCount(1)
  await expect(preview(page)).toBeHidden()
})

/** Mounts a Preview round `child` inside a form and a parent that counts the
 *  clicks reaching it. */
const mountIn = (page: Page, child: 'submit' | 'link' | 'button') =>
  page.evaluate((child) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const trigger =
      child === 'link'
        ? h(
            'a',
            {
              href: '#target',
              onClick: () => window.calls.push(['click']),
            },
            'Go',
          )
        : h(
            'button',
            {
              type: child === 'submit' ? 'submit' : 'button',
              onClick: (event: {
                currentTarget: Element | null
                shiftKey: boolean
              }) =>
                window.calls.push([
                  'click',
                  event.currentTarget?.tagName ?? 'none',
                  event.shiftKey,
                ]),
            },
            'Go',
          )
    return mount(
      h(
        'main',
        null,
        h(
          'form',
          {
            onSubmit: (event: { preventDefault: () => void }) => {
              event.preventDefault()
              window.calls.push(['submit'])
            },
          },
          h(
            'div',
            { onClick: () => window.calls.push(['parent']) },
            h(ui.Preview, { details: h('p', null, 'D'), children: trigger }),
          ),
        ),
      ),
    )
  }, child)

// React Aria's press stops a click reaching an ancestor, a mouse click's too, so
// no test here expects the `parent` the mount records.
const calls = (page: Page) => page.evaluate(() => window.calls)

test('Enter and Space press a button once each, as a click does', async ({
  page,
}) => {
  await mountIn(page, 'button')
  await page.getByRole('button', { name: 'Go' }).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  const keys = await calls(page)
  expect(keys.filter(([c]) => c === 'click')).toEqual([
    ['click', 'BUTTON', false],
    ['click', 'BUTTON', false],
  ])
  await page.getByRole('button', { name: 'Go' }).click()
  expect(await calls(page)).toHaveLength(3)
  expect((await calls(page)).filter(([c]) => c === 'parent')).toEqual([])
})

test('a submit button submits its form once, on a click and on a key', async ({
  page,
}) => {
  await mountIn(page, 'submit')
  const go = page.getByRole('button', { name: 'Go' })
  await go.click()
  await go.focus()
  await page.keyboard.press('Enter')
  const all = await calls(page)
  expect(all.filter(([c]) => c === 'submit')).toHaveLength(2)
  expect(all.filter(([c]) => c === 'parent')).toEqual([])
})

// Space is the key whose click Preview makes in every browser; Firefox's own
// click on Enter carries no modifier, with or without a Preview.
test('a modifier held with Space reaches the button’s click', async ({
  page,
}) => {
  await mountIn(page, 'button')
  await page.getByRole('button', { name: 'Go' }).focus()
  await page.keyboard.press('Shift+Space')
  expect(await calls(page)).toEqual([['click', 'BUTTON', true]])
})

test('a link child still follows on a click and on Enter, and calls its own click', async ({
  page,
}) => {
  await mountIn(page, 'link')
  const go = page.getByRole('link', { name: 'Go' })
  await go.click()
  await expect(page).toHaveURL(/#target$/)
  await page.evaluate(() => (location.hash = ''))
  await go.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#target$/)
  const all = await calls(page)
  expect(all.filter(([c]) => c === 'click')).toHaveLength(2)
  expect(all.filter(([c]) => c === 'parent')).toEqual([])
})
