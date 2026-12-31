import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { contrast, drawn } from './rules/contrast'
import { expectFloats } from './rules/floats'
import {
  expectFadeOnly,
  expectInstant,
  expectOrigin,
  hold,
  landed,
  release,
  slow,
  stops,
} from './rules/motion'
import { expectSurface } from './rules/preview'

/** Mounts a KeyControl, `props` over its own, between a link and two Buttons,
 *  one that signs and one that does not; in a Dialog or a Drawer when `within`
 *  says. */
const mount = (page: Page, props: object = {}, within?: 'dialog' | 'drawer') =>
  page.evaluate(
    ({ props, within }) => {
      const { ui, h, mount } = window.harness
      window.calls = []
      const control = h(ui.KeyControl, {
        state: 'ready',
        href: '#signing',
        linkProps: { rel: 'help' },
        ...props,
      })
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      return mount(
        h(
          'main',
          null,
          h('h1', null, 'KeyControl'),
          h('a', { href: '#before' }, 'Before'),
          h(
            ui.Button,
            {
              badges: ['user-signature'],
              'aria-describedby': (props as { id?: string }).id,
            },
            'Record value',
          ),
          h(ui.Button, { variant: 'secondary' }, 'Cancel'),
          within
            ? h(
                ui.Dialog,
                {
                  side: within === 'dialog' ? undefined : 'end',
                  open: true,
                  title: 'Layer',
                  onClose: () => window.calls.push(['close']),
                } as never,
                control,
              )
            : control,
        ),
      )
    },
    { props, within },
  )

const trigger = (page: Page) => page.locator('.mc-key-control-trigger')
const panel = (page: Page) => page.locator('.mc-key-control-panel')
/** Whether the trigger is lit: its accent ring, read from its box-shadow. */
const lit = (page: Page) =>
  trigger(page).evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--mc-line-accent)'
    el.append(probe)
    const accent = getComputedStyle(probe).color
    probe.remove()
    return getComputedStyle(el).boxShadow.includes(accent)
  })
const ringed = (page: Page, name: string) =>
  page
    .getByRole('button', { name, exact: true })
    .evaluate((el) => getComputedStyle(el).boxShadow !== 'none')
const tab = (browserName: string) =>
  browserName === 'webkit' ? 'Alt+Tab' : 'Tab'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('ready, it is a button named by its words, its explanation closed', async ({
  page,
}) => {
  await mount(page)
  await expect(trigger(page)).toHaveRole('button')
  await expect(trigger(page)).toHaveAccessibleName('Key set up')
  await expect(page.locator('.mc-key-control')).toHaveAttribute(
    'data-state',
    'ready',
  )
  await expect(panel(page)).toHaveCount(0)
})

test('a hover opens the explanation, a dialog named by its title, with the link; leaving closes it', async ({
  page,
}) => {
  await mount(page)
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(panel(page)).toBeVisible()
  await expect(panel(page)).toHaveRole('dialog')
  await expect(panel(page)).toHaveAccessibleName('Your passkey')
  await expect(panel(page)).toContainText('private key')
  const link = panel(page).getByRole('link', { name: 'How signing works' })
  await expect(link).toHaveAttribute('href', '#signing')
  await expect(link).toHaveAttribute('rel', 'help')
  await page.mouse.move(1, 1)
  await expect(panel(page)).toBeHidden()
})

test('keyboard focus opens it, Tab reaches the link, Escape closes it back on the trigger, and Enter opens it again', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('button', { name: 'Cancel' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(trigger(page)).toBeFocused()
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(
    panel(page).getByRole('link', { name: 'How signing works' }),
  ).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
  await expect(trigger(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(panel(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(panel(page)).toBeHidden()
})

test('its panel grows from the pill, by a fade alone under each stop, and opened by a key lands at once', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.mouse.move(1, 1)
  let undo = await slow(page, '.mc-grow')
  await hold(page)
  await trigger(page).hover()
  await expect(page.locator('.mc-grow[data-entering]')).toHaveCount(1)
  await expectOrigin(panel(page))
  await release(page)
  await undo()
  await page.mouse.move(1, 1)
  await expect(panel(page)).toBeHidden()
  await stops(page, async () => {
    undo = await slow(page, '.mc-grow')
    await hold(page)
    await trigger(page).hover()
    await expect(page.locator('.mc-grow[data-entering]')).toHaveCount(1)
    await expectFadeOnly(panel(page))
    await release(page)
    await undo()
    await page.mouse.move(1, 1)
    await expect(panel(page)).toBeHidden()
  })
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await page.getByRole('button', { name: 'Cancel' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(panel(page)).toBeVisible()
  await expectInstant(panel(page))
})

for (const [state, words] of [
  ['ready', /Key set up/],
  ['unset', /No key on this device/],
] as const)
  test(`${state}, its id lands on the pill, closed and open, and a signing Button described by it has the pill's words`, async ({
    page,
  }) => {
    await mount(page, { state, id: 'key-state' })
    const button = page.getByRole('button', { name: 'Record value' })
    await expect(trigger(page)).toHaveAttribute('id', 'key-state')
    await expect(button).toHaveAccessibleDescription(words)
    await page.mouse.move(1, 1)
    await trigger(page).hover()
    await expect(panel(page)).toBeVisible()
    await expect(trigger(page)).toHaveAttribute('id', 'key-state')
    await expect(button).toHaveAccessibleDescription(words)
  })

test('a click with no pointer, as a screen reader sends, opens it', async ({
  page,
}) => {
  await mount(page)
  await trigger(page).evaluate((button) =>
    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 }),
    ),
  )
  await expect(panel(page)).toBeVisible()
})

test('with no href it draws no link, and children replace the explanation', async ({
  page,
}) => {
  await mount(page, {
    href: undefined,
    title: 'Signing',
    children: 'Our own words.',
  })
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(panel(page)).toHaveAccessibleName('Signing')
  await expect(panel(page)).toContainText('Our own words.')
  await expect(panel(page)).not.toContainText('private key')
  await expect(panel(page).getByRole('link')).toHaveCount(0)
})

test('unset, it says so, in the caution tone at 4.5:1 in light and dark', async ({
  page,
}) => {
  await mount(page, { state: 'unset' })
  await expect(trigger(page)).toHaveAccessibleName('No key on this device')
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    const [ink, fill, wantInk, wantFill] = await drawn(trigger(page), [
      'color',
      'background-color',
      'var(--mc-tone-caution-ink)',
      'var(--mc-tone-caution-fill)',
    ])
    expect([ink, fill], scheme).toEqual([wantInk, wantFill])
    expect(contrast(ink!, fill!), scheme).toBeGreaterThanOrEqual(4.5)
  }
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect(panel(page)).toContainText('no passkey')
})

test('ready, the pill and its explanation read the float tokens in light and dark', async ({
  page,
}) => {
  await mount(page)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await expectFloats(trigger(page), scheme)
  }
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await expectFloats(panel(page), scheme)
  }
})

test('a signing Button hovered or focused lights it, and an unmarked one does not', async ({
  page,
  browserName,
}) => {
  await mount(page)
  expect(await lit(page)).toBe(false)
  await page.mouse.move(1, 1)
  await page.getByRole('button', { name: 'Cancel' }).hover()
  expect(await lit(page)).toBe(false)
  await page.getByRole('button', { name: 'Record value' }).hover()
  await expect.poll(() => lit(page)).toBe(true)
  await page.mouse.move(1, 1)
  await expect.poll(() => lit(page)).toBe(false)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('button', { name: 'Record value' })).toBeFocused()
  await expect.poll(() => lit(page)).toBe(true)
  await page.keyboard.press(tab(browserName))
  await expect.poll(() => lit(page)).toBe(false)
})

test('a signing button outside any React root lights it: the link is the page style alone', async ({
  page,
}) => {
  await mount(page)
  await page.evaluate(() => {
    const button = document.createElement('button')
    button.className = 'mc-button mc-button-primary mc-button-signs'
    button.textContent = 'Signed elsewhere'
    document.body.append(button)
  })
  await page.mouse.move(1, 1)
  await page.getByRole('button', { name: 'Signed elsewhere' }).hover()
  await expect.poll(() => lit(page)).toBe(true)
})

test('hovering or opening it lights each signing Button, and no other', async ({
  page,
}) => {
  await mount(page)
  expect(await ringed(page, 'Record value')).toBe(false)
  await page.mouse.move(1, 1)
  await trigger(page).hover()
  await expect.poll(() => ringed(page, 'Record value')).toBe(true)
  expect(await ringed(page, 'Cancel')).toBe(false)
  await page.mouse.move(1, 1)
  await expect.poll(() => ringed(page, 'Record value')).toBe(false)
})

for (const dir of ['ltr', 'rtl'] as const)
  test(`in ${dir} it sits 1rem in from the bottom-end corner`, async ({
    page,
  }) => {
    await page.evaluate((d) => (document.documentElement.dir = d), dir)
    await mount(page)
    const at = await trigger(page).evaluate((el) => {
      const box = el.getBoundingClientRect()
      return {
        left: box.left,
        right: innerWidth - box.right,
        bottom: innerHeight - box.bottom,
      }
    })
    expect(at.bottom).toBeCloseTo(16, 1)
    expect(dir === 'ltr' ? at.right : at.left).toBeCloseTo(16, 1)
  })

test('it sits above a docked CreateButton, and the toasts rise above it', async ({
  page,
}) => {
  // A CreateButton docks to the corner below 48rem.
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page)
  const bottom = () =>
    page.evaluate(() => {
      const toasts = document.createElement('div')
      toasts.className = 'mc-toasts'
      document.body.append(toasts)
      const at = {
        key:
          innerHeight -
          document
            .querySelector('.mc-key-control-trigger')!
            .getBoundingClientRect().bottom,
        keyTop:
          innerHeight -
          document
            .querySelector('.mc-key-control-trigger')!
            .getBoundingClientRect().top,
        toasts: innerHeight - toasts.getBoundingClientRect().bottom,
      }
      toasts.remove()
      return at
    })
  const alone = await bottom()
  expect(alone.toasts).toBeGreaterThan(alone.keyTop)
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.KeyControl, { state: 'ready' }),
        h(ui.PageHeader, {
          title: 'Topics',
          action: h(ui.CreateButton, {
            label: 'New topic',
            onPress: () => {},
          }),
        }),
      ),
    )
  })
  const create = await page
    .getByRole('button', { name: 'New topic' })
    .evaluate((el) => innerHeight - el.getBoundingClientRect().top)
  const stacked = await bottom()
  expect(stacked.key).toBeGreaterThan(create)
  expect(stacked.toasts).toBeGreaterThan(stacked.keyTop)
})

const cite = {
  citation: {
    title: 'A page',
    authors: [],
    date: '2026',
    publisher: 'MetaCensus',
    url: 'https://example.org/a',
  },
  risHref: '#ris',
  bibHref: '#bib',
}

test("it sits above CiteThisPage's button, and hides while its panel is open", async ({
  page,
}) => {
  await page.evaluate((cite) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.KeyControl, { state: 'ready' }),
        h(ui.CiteThisPage, cite),
      ),
    )
  }, cite)
  const button = page.getByRole('button', { name: 'Cite this page' })
  const top = await button.evaluate((el) => el.getBoundingClientRect().top)
  const bottom = await trigger(page).evaluate(
    (el) => el.getBoundingClientRect().bottom,
  )
  expect(bottom).toBeLessThan(top)
  await button.click()
  await expect(trigger(page)).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(trigger(page)).toBeVisible()
})

test('with a docked CreateButton and CiteThisPage on one page, it sits above both', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.evaluate((cite) => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(ui.KeyControl, { state: 'ready' }),
        h(ui.CiteThisPage, cite),
        h(ui.PageHeader, {
          title: 'Topics',
          action: h(ui.CreateButton, {
            label: 'New topic',
            onPress: () => {},
          }),
        }),
      ),
    )
  }, cite)
  const bottom = await trigger(page).evaluate(
    (el) => el.getBoundingClientRect().bottom,
  )
  for (const name of ['Cite this page', 'New topic']) {
    const top = await page
      .getByRole('button', { name })
      .evaluate((el) => el.getBoundingClientRect().top)
    expect(bottom, name).toBeLessThan(top)
  }
})

test('on a phone it is the key alone, still named, and the page does not scroll sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await mount(page)
  await expect(trigger(page)).toHaveAccessibleName('Key set up')
  const box = (await trigger(page).boundingBox())!
  expect([box.width, box.height]).toEqual([44, 44])
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test(
  'it has no accessibility violations, closed and open, in each state, light and dark',
  { tag: '@chromium-only' },
  async ({ page }) => {
    for (const state of ['ready', 'unset'] as const) {
      await mount(page, { state })
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme })
        await page.mouse.move(1, 1)
        await expect(panel(page)).toHaveCount(0)
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `${state} ${scheme} closed`,
        ).toEqual([])
        await trigger(page).hover()
        await expect(panel(page)).toBeVisible()
        await landed(page)
        expect(
          (await new AxeBuilder({ page }).analyze()).violations,
          `${state} ${scheme} open`,
        ).toEqual([])
      }
    }
  },
)

for (const reducedMotion of ['no-preference', 'reduce'] as const)
  test.describe(`with ${reducedMotion} motion`, () => {
    test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion }))

    test('its explanation is on the Popover surface, at least 320px wide, and opens on hover and on focus', async ({
      page,
      browserName,
    }) => {
      await mount(page)
      await page.mouse.move(1, 1)
      await trigger(page).hover()
      await expectSurface(panel(page), reducedMotion === 'no-preference')
      await page.mouse.move(1, 1)
      await expect(panel(page)).toBeHidden()
      await page.getByRole('button', { name: 'Cancel' }).focus()
      await page.keyboard.press(tab(browserName))
      await expectSurface(panel(page), reducedMotion === 'no-preference')
    })

    for (const within of ['dialog', 'drawer'] as const)
      test(`Escape over a ${within} closes only the explanation`, async ({
        page,
      }) => {
        await mount(page, {}, within)
        await page.mouse.move(1, 1)
        await trigger(page).hover()
        await expect(panel(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(panel(page)).toBeHidden()
        await expect(page.getByRole('dialog', { name: 'Layer' })).toBeVisible()
        expect(await page.evaluate(() => window.calls)).toEqual([])
      })

    test('opening a Popover closes the explanation', async ({ page }) => {
      await page.evaluate(() => {
        const { ui, h, mount } = window.harness
        return mount(
          h(
            'main',
            null,
            h(ui.KeyControl, { state: 'ready' }),
            h(ui.Popover, { trigger: 'About', children: h('p', null, 'Hi') }),
          ),
        )
      })
      await page.getByRole('button', { name: 'About' }).focus()
      await page.mouse.move(1, 1)
      await trigger(page).hover()
      await expect(panel(page)).toBeVisible()
      // The pointer stays on the trigger, so only the stack closes it.
      await page.keyboard.press('Enter')
      await expect(page.locator('.mc-popover-surface')).toHaveCount(1)
      await expect(panel(page)).toBeHidden()
    })
  })
