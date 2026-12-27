import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { landed } from './rules/motion'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { EntityRef } from '@metacensus/library-ui'
import { expectFloats } from './rules/floats'
import { expectProseLink } from './rules/link'
import { expectSaidInWords } from './rules/words'
import { expectSurface, settled } from './rules/preview'

const name = 'Check the toxicity table'
const facts = ['Assigned to Casey Sample 3', 'Due in four days']
const status = { tone: 'progress', label: 'In progress' } as const

/** Mounts a task's EntityRef in a sentence, between two links, in a Dialog or
 *  a Drawer when `within` says. */
const mount = (page: Page, within?: 'dialog' | 'drawer') =>
  page.evaluate(
    ({ name, facts, status, within }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      const sentence = h(
        'p',
        null,
        'Its counts wait on ',
        h(ui.EntityRef, {
          href: '#task',
          kind: 'Task',
          facts,
          status,
          children: name,
        }),
        '.',
      )
      const layer = ui.Dialog
      const side = within === 'dialog' ? undefined : 'end'
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'EntityRef'),
          h('a', { href: '#before' }, 'Before'),
          within
            ? h(
                layer,
                {
                  side,
                  open: true,
                  title: 'Layer',
                  onClose: () => window.calls.push(['close']),
                } as never,
                sentence,
              )
            : sentence,
          h('a', { href: '#after' }, 'After'),
        ),
      )
    },
    { name, facts, status, within },
  )

const link = (page: Page) => page.locator('a[href="#task"]')
const preview = (page: Page) => page.locator('.mc-entity-ref-preview')

/** Runs `act` and returns how long after `start` reached the link the preview
 *  appeared, timed in the page by watchers set before `act` runs. Throws when
 *  `start` or the preview never comes. */
const opensAfter = async (
  page: Page,
  start: 'pointerenter' | 'focus',
  act: () => Promise<unknown>,
) => {
  // A handle to an object, so that the open it holds is not awaited here.
  const watch = await page.evaluateHandle((start) => {
    let began: number | undefined
    document
      .querySelector('a[href="#task"]')!
      .addEventListener(start, () => (began ??= performance.now()))
    const opened = new Promise<number>((resolve, reject) => {
      const observer = new MutationObserver(() => {
        if (!document.querySelector('.mc-entity-ref-preview')) return
        observer.disconnect()
        if (began === undefined)
          reject(new Error(`the preview opened with no ${start} on the link`))
        else resolve(performance.now() - began)
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
    // Its rejection is caught where it is awaited, after `act`.
    // eslint-disable-next-line no-restricted-syntax -- awaited after `act`, where the rejection fails the test
    opened.catch(() => {})
    return { opened, began: () => began }
  }, start)
  await act()
  return watch.evaluate(
    ({ opened, began }, start) =>
      Promise.race([
        opened,
        new Promise<never>((_, reject) =>
          setTimeout(() => {
            const missed = began() === undefined
            reject(
              new Error(
                missed
                  ? `no ${start} reached the link`
                  : `the preview did not open within 5 s of ${start}`,
              ),
            )
          }, 5000),
        ),
      ]),
    start,
  )
}

/** Sets each scheme on the page and runs axe in it. The preview is a
 *  dialog with no name, so that its text describes the link. */
const axe = async (page: Page) => {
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
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('with no JavaScript it is a link to its page, named by its hidden kind and its name', async ({
  page,
}) => {
  await page.evaluate(
    (html) => {
      document.getElementById('root')!.innerHTML = `<main><p>${html}</p></main>`
    },
    renderToString(
      createElement(EntityRef, {
        href: '#task',
        kind: 'Task',
        facts,
        children: name,
      }),
    ),
  )
  await expect(link(page)).toHaveAccessibleName(`Task: ${name}`)
  await expectSaidInWords(link(page), ['Task', name])
  const kind = (await link(page).locator('.mc-entity-ref-kind').boundingBox())!
  expect(kind.width * kind.height).toBeLessThanOrEqual(1)
})

test('a hover opens the preview after its delay, showing the kind, the name, each fact and the status, and crossing onto it keeps it open', async ({
  page,
}) => {
  await mount(page)
  // React Aria counts a hover once the pointer has moved on the page.
  await page.mouse.move(1, 1)
  const shown = await opensAfter(page, 'pointerenter', () => link(page).hover())
  // React Aria's PreviewTrigger waits 600 ms.
  expect(shown).toBeGreaterThanOrEqual(590)
  await expect(preview(page)).toHaveRole('dialog')
  await expect(preview(page).locator('p')).toHaveText(['Task', name, ...facts])
  await expect(preview(page).locator('.mc-status-chip')).toHaveText(
    status.label,
  )
  // React Aria ends the preview with a hidden Dismiss button, for a screen
  // reader that has moved into it.
  await expect(link(page)).toHaveAccessibleDescription(
    `Task ${name} ${facts.join(' ')} ${status.label} Dismiss`,
  )
  await preview(page).hover()
  // Longer than the 200 ms React Aria waits before it closes.
  await page.waitForTimeout(600)
  await expect(preview(page)).toBeVisible()
  await page.mouse.move(1, 1)
  await expect(preview(page)).toBeHidden()
  await expect(link(page)).toHaveAccessibleDescription('')
})

test('keyboard focus opens it after its delay, Escape closes it keeping focus, and Enter follows the link', async ({
  page,
  browserName,
}) => {
  // WebKit tabs to links only with Alt.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  const shown = await opensAfter(page, 'focus', () => page.keyboard.press(tab))
  await expect(link(page)).toBeFocused()
  expect(shown).toBeGreaterThanOrEqual(590)
  await expect(preview(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview(page)).toBeHidden()
  await expect(link(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#task$/)
})

for (const scheme of ['light', 'dark'] as const)
  test(`its preview floats on the float tokens in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await page.mouse.move(1, 1)
    await link(page).hover()
    await expectFloats(preview(page), scheme)
  })

for (const scheme of ['light', 'dark'] as const)
  test(`its link is drawn as Prose draws one, in ${scheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await mount(page)
    await expectProseLink(link(page))
  })

test(
  'axe passes with the preview open, in light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    await mount(page)
    await page.mouse.move(1, 1)
    await link(page).hover()
    await expect(preview(page)).toBeVisible()
    await settled(page)
    await axe(page)
  },
)

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`with ${reducedMotion} motion`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion }))

    test('its preview is on the Popover surface, at least 320px wide, and opens on hover and on focus', async ({
      page,
      browserName,
    }) => {
      await mount(page)
      await page.mouse.move(1, 1)
      await link(page).hover()
      await expectSurface(preview(page), reducedMotion === 'no-preference')
      await page.mouse.move(1, 1)
      await expect(preview(page)).toBeHidden()
      await page.getByRole('link', { name: 'Before' }).focus()
      await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')
      await expectSurface(preview(page), reducedMotion === 'no-preference')
    })

    for (const within of ['dialog', 'drawer'] as const)
      test(`Escape over a ${within} closes only the preview`, async ({
        page,
      }) => {
        await mount(page, within)
        await page.mouse.move(1, 1)
        // Moved to by its box: an actionability check reads the paragraph
        // around a link in a modal as covering it, though a pointer reaches it.
        await landed(page)
        const box = (await link(page).boundingBox())!
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await expect(preview(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(preview(page)).toBeHidden()
        await expect(page.getByRole('dialog', { name: 'Layer' })).toBeVisible()
        expect(await page.evaluate(() => window.calls)).toEqual([])
      })

    test('opening a Popover closes the preview', async ({ page }) => {
      await page.evaluate(
        ({ name, facts }) => {
          const { ui, h, mount } = window.harness
          return mount(
            h(
              'main',
              null,
              h(
                'p',
                null,
                h(ui.EntityRef, {
                  href: '#task',
                  kind: 'Task',
                  facts,
                  children: name,
                }),
              ),
              h(ui.Popover, { trigger: 'About', children: h('p', null, 'Hi') }),
            ),
          )
        },
        { name, facts },
      )
      await page.getByRole('button', { name: 'About' }).focus()
      await page.mouse.move(1, 1)
      await link(page).hover()
      await expect(preview(page)).toBeVisible()
      // The pointer stays on the link, so only the stack closes the preview.
      await page.keyboard.press('Enter')
      await expect(page.locator('.mc-popover-surface')).toHaveCount(1)
      await expect(preview(page)).toBeHidden()
    })
  })

test('with neither facts nor status it is a plain link, and its linkProps reach the anchor', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    return mount(
      h(
        'main',
        null,
        h(ui.EntityRef, {
          href: '#plain',
          kind: 'Paper',
          children: 'Dosing',
          linkProps: {
            onClick: (event: { preventDefault: () => void }) => {
              event.preventDefault()
              window.calls.push(['click'])
            },
          },
        }),
      ),
    )
  })
  const plain = page.getByRole('link', { name: 'Paper: Dosing' })
  await expect(plain).not.toHaveAttribute('aria-haspopup')
  await plain.click()
  expect(await page.evaluate(() => window.calls)).toEqual([['click']])
  await expect(page).not.toHaveURL(/#plain$/)
})

test.describe('under touch emulation', () => {
  test.use({ hasTouch: true })

  test('a long press opens the preview, and a tap follows the link', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'firefox', 'Firefox emulates no touch screen')
    await mount(page)
    // Playwright has no long press: a touch pointer held past React Aria's
    // 500 ms threshold.
    await link(page).evaluate(async (a) => {
      const { x, y } = a.getBoundingClientRect()
      const touch = (type: string) =>
        a.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            pointerId: 2,
            pointerType: 'touch',
            isPrimary: true,
            width: 20,
            height: 20,
            pressure: type === 'pointerdown' ? 0.5 : 0,
            buttons: type === 'pointerdown' ? 1 : 0,
            clientX: x + 4,
            clientY: y + 4,
          }),
        )
      touch('pointerdown')
      await new Promise((resolve) => setTimeout(resolve, 800))
      touch('pointerup')
    })
    await expect(preview(page)).toBeVisible()
    await expect(page).not.toHaveURL(/#task$/)
    await page.keyboard.press('Escape')
    await expect(preview(page)).toBeHidden()
    // The synthetic long press leaves React Aria's prevent-click listener in
    // place for 100 ms after its pointerup.
    await page.waitForTimeout(200)
    await link(page).tap()
    await expect(page).toHaveURL(/#task$/)
  })
})
