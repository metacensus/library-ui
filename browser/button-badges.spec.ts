import { expect, test, type Page } from '@playwright/test'
import type { ButtonBadge } from '@metacensus/library-ui'
import { expectFadeOnly, slow, stops } from './rules/motion'

declare global {
  interface Window {
    /** When the panel showed. */
    seen: number[]
  }
}

const tab = (browserName: string) =>
  browserName === 'webkit' ? 'Alt+Tab' : 'Tab'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

/** Mounts a badged button between two plain links and a paragraph below it, in
 *  a page tall enough to scroll. */
const mount = (page: Page, props: object = {}) =>
  page.evaluate((props) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    return mount(
      h(
        'main',
        { style: { padding: '4rem 1.5rem' } },
        h('h1', null, 'Badges'),
        h('a', { href: '#before' }, 'Before'),
        h(
          'p',
          null,
          h(
            ui.Button,
            {
              badges: ['user-signature', 'org-signature', 'hash-chain'],
              onClick: () => window.calls.push(['press']),
              ...props,
            },
            'Register',
          ),
        ),
        h('p', { id: 'below' }, 'Text below the button.'),
        h('a', { href: '#after' }, 'After'),
      ),
    )
  }, props)

const panel = (page: Page) => page.locator('.mc-badge-panel')
const strip = (page: Page) => page.locator('.mc-badge-strip')
const button = (page: Page) => page.getByRole('button', { name: 'Register' })
/** Once the panel's unfolding is over, when its badges no longer sit over the
 *  ones on the button. */
const settled = (page: Page) =>
  expect
    .poll(() =>
      panel(page).evaluate(
        (el) =>
          el
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === 'running').length,
      ),
    )
    .toBe(0)
/** Blurs the button while it is busy, which keeps its press, and then ends
 *  the busy spell. */
const busyBlur = (page: Page) =>
  button(page).evaluate((el) => {
    el.setAttribute('aria-busy', 'true')
    el.blur()
    el.removeAttribute('aria-busy')
  })
const shown = (page: Page) =>
  panel(page).evaluate((el) => getComputedStyle(el).visibility === 'visible')

test('the panel is closed at rest, opens over the badges with the three names, and closes when the pointer leaves', async ({
  page,
}) => {
  await mount(page)
  await page.mouse.move(1, 1)
  expect(await shown(page)).toBe(false)
  await button(page).hover({ position: { x: 20, y: 20 } })
  expect(await shown(page), 'the button alone does not open it').toBe(false)
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  await expect(panel(page)).toHaveText('User signatureOrg signatureHash chain')
  // The pointer can travel from the badges to the panel and keep it open.
  await panel(page).hover()
  expect(await shown(page)).toBe(true)
  await page.mouse.move(1, 1)
  await expect.poll(() => shown(page)).toBe(false)
})

test('Escape closes a panel the pointer holds open, and the next entry opens it again', async ({
  page,
}) => {
  await mount(page)
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  await page.keyboard.press('Escape')
  await expect.poll(() => shown(page)).toBe(false)
  await page.mouse.move(1, 1)
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
})

test('keyboard focus is on the button and no badge is a stop; focusing the button opens the panel, which Escape closes and blurring closes again', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
  await page.keyboard.press('Escape')
  await expect.poll(() => shown(page)).toBe(false)
  await expect(button(page)).toBeFocused()
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  expect(await shown(page)).toBe(false)
  expect(
    await page
      .locator('.mc-badge-strip, .mc-badge')
      .evaluateAll(
        (all) =>
          all.filter((el) => el.tabIndex >= 0 || el.matches('a, button'))
            .length,
      ),
  ).toBe(0)
})

test('with a link, the panel keeps open as focus moves from the button to the link, and Tab then leaves it', async ({
  page,
  browserName,
}) => {
  await mount(page, { badgesHref: '#marks', badgesLinkProps: { rel: 'help' } })
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await page.keyboard.press(tab(browserName))
  const link = panel(page).getByRole('link', { name: 'About these marks' })
  await expect(link).toBeFocused()
  expect(await shown(page)).toBe(true)
  await expect(link).toHaveAttribute('href', '#marks')
  await expect(link).toHaveAttribute('rel', 'help')
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  expect(await shown(page)).toBe(false)
})

test('a press on the button with a mouse does not open the panel, and the link is no tab stop while it is closed', async ({
  page,
  browserName,
}) => {
  await mount(page, { badgesHref: '#marks' })
  await button(page).click({ position: { x: 20, y: 20 } })
  expect(await page.evaluate(() => window.calls)).toEqual([['press']])
  expect(await shown(page)).toBe(false)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await page.keyboard.press('Escape')
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
})

test('every badge is drawn over the button and outside it, so a press on a badge lands on no button', async ({
  page,
}) => {
  await mount(page)
  const hits = await page
    .locator('.mc-badge-strip > .mc-badge')
    .evaluateAll((marks) =>
      marks.map((mark) => {
        const box = mark.getBoundingClientRect()
        const hit = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        )
        return {
          badge: mark.contains(hit),
          pressed: hit?.closest('button') !== null,
        }
      }),
    )
  expect(hits).toEqual([
    { badge: true, pressed: false },
    { badge: true, pressed: false },
    { badge: true, pressed: false },
  ])
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true })
  test.skip(
    ({ browserName }) => browserName === 'firefox',
    'Firefox has no touch emulation',
  )

  test('a tap on a badge opens the panel and never presses the button; a second tap or a tap elsewhere closes it', async ({
    page,
  }) => {
    await mount(page)
    const box = (await strip(page).boundingBox())!
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await page.touchscreen.tap(at.x, at.y)
    await expect.poll(() => shown(page)).toBe(true)
    expect(await page.evaluate(() => window.calls)).toEqual([])
    await settled(page)
    await page.touchscreen.tap(at.x, at.y)
    await expect.poll(() => shown(page)).toBe(false)
    await page.touchscreen.tap(at.x, at.y)
    await expect.poll(() => shown(page)).toBe(true)
    await settled(page)
    await page.touchscreen.tap(5, 600)
    await expect.poll(() => shown(page)).toBe(false)
    expect(await page.evaluate(() => window.calls)).toEqual([])
  })

  test('a tap on the badges ends a keyboard press, so focus opens the panel again and Escape closes it', async ({
    page,
    browserName,
  }) => {
    await mount(page)
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(tab(browserName))
    await page.keyboard.press('Enter')
    await expect.poll(() => shown(page)).toBe(false)
    await busyBlur(page)
    const box = (await strip(page).boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect.poll(() => shown(page)).toBe(true)
    await settled(page)
    await page.touchscreen.tap(5, 600)
    await expect.poll(() => shown(page)).toBe(false)
    await page.getByRole('link', { name: 'Before' }).focus()
    await page.keyboard.press(tab(browserName))
    await expect(button(page)).toBeFocused()
    await expect.poll(() => shown(page)).toBe(true)
    await page.keyboard.press('Escape')
    await expect.poll(() => shown(page)).toBe(false)
  })
})

test('opening the panel shifts nothing: no box moves and the page does not grow', async ({
  page,
}) => {
  await mount(page)
  const read = () =>
    page.evaluate(() => ({
      boxes: [...document.querySelectorAll('main *')]
        .filter((el) => !el.closest('.mc-badge-panel'))
        .map((el) => JSON.stringify(el.getBoundingClientRect())),
      size: [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ],
    }))
  const before = await read()
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  expect(await read()).toEqual(before)
  await page.keyboard.press('Escape')
  await page.mouse.move(1, 1)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press('Tab')
  expect(await read()).toEqual(before)
})

test('the panel unfolds, and under reduced motion fades in with nothing moving', async ({
  page,
}) => {
  await mount(page)
  const names = () =>
    page.evaluate(() => {
      const row = document.querySelectorAll('.mc-badge-row .mc-badge')[1]!
      return [
        getComputedStyle(document.querySelector('.mc-badge-panel')!)
          .animationName,
        getComputedStyle(row).animationName,
      ]
    })
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  expect(await names()).toEqual(['mc-badge-fade', 'mc-badge-fly'])
  await page.mouse.move(1, 1)
  await expect.poll(() => shown(page)).toBe(false)
  await stops(page, async () => {
    const undo = await slow(page, '.mc-button-badged')
    await strip(page).hover()
    await expect.poll(() => shown(page)).toBe(true)
    expect(await names()).toEqual(['mc-badge-fade', 'mc-badge-fly'])
    await expectFadeOnly(page.locator('.mc-badge-panel'))
    await undo()
    await page.mouse.move(1, 1)
    await expect.poll(() => shown(page)).toBe(false)
  })
})

for (const width of [400, 1200])
  test(`at ${width}px the panel stays on the screen, from a button at either edge`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.evaluate(() => {
      const { ui, h, mount } = window.harness
      const badges: ButtonBadge[] = [
        'user-signature',
        'org-signature',
        'hash-chain',
      ]
      return mount(
        h(
          'main',
          { style: { padding: '4rem 0.5rem' } },
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'space-between' } },
            h(ui.Button, { badges, badgesHref: '#x' }, 'Left'),
            h(ui.Button, { badges, badgesHref: '#x' }, 'Right'),
          ),
          h(
            'div',
            { style: { marginTop: '40rem' } },
            h(ui.Button, { badges, badgesHref: '#x' }, 'Bottom'),
          ),
        ),
      )
    })
    for (const name of ['Left', 'Right', 'Bottom']) {
      await page.mouse.move(1, 1)
      const wrap = page
        .locator('.mc-button-badged')
        .filter({ has: page.getByRole('button', { name }) })
      await wrap.scrollIntoViewIfNeeded()
      await wrap.locator('.mc-badge-strip').hover()
      const open = wrap.locator('.mc-badge-panel')
      await expect
        .poll(() => open.evaluate((el) => getComputedStyle(el).visibility))
        .toBe('visible')
      const box = (await open.boundingBox())!
      expect(box.x, name).toBeGreaterThanOrEqual(0)
      expect(box.y, name).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, name).toBeLessThanOrEqual(width)
      expect(box.y + box.height, name).toBeLessThanOrEqual(800)
    }
  })

for (const where of [
  'a table row',
  'a scroll area',
  'a dialog footer',
] as const)
  test(`badges and panel are not clipped in ${where}`, async ({ page }) => {
    await page.evaluate((where) => {
      const { ui, h, mount } = window.harness
      const badges: ButtonBadge[] = [
        'user-signature',
        'org-signature',
        'hash-chain',
      ]
      const target = h(ui.Button, { badges, badgesHref: '#x' }, 'Target')
      document.body.style.background = 'var(--mc-ground)'
      document.body.style.color = 'var(--mc-ink)'
      const scenes = {
        'a table row': h(
          'div',
          { className: 'mc-data-table-scroll' },
          h(
            'table',
            { className: 'mc-table' },
            h(
              'thead',
              null,
              h('tr', null, h('th', null, 'Name'), h('th', null, '')),
            ),
            h(
              'tbody',
              null,
              h('tr', null, h('td', null, 'Row'), h('td', null, target)),
            ),
          ),
        ),
        'a scroll area': h(
          'div',
          {
            style: {
              overflow: 'auto',
              maxHeight: '6rem',
              padding: '1rem',
              border: '1px solid gray',
            },
          },
          target,
          h('div', { style: { height: '10rem' } }),
        ),
        'a dialog footer': h(
          ui.Dialog,
          { open: true, title: 'Dialog', onClose: () => {} } as never,
          h('p', null, 'Confirm the change.'),
          h(
            'div',
            {
              style: { display: 'flex', justifyContent: 'end', gap: '0.75rem' },
            },
            h(ui.Button, { variant: 'secondary' }, 'Cancel'),
            target,
          ),
        ),
      }
      return mount(h('main', null, h('h1', null, 'Clip'), scenes[where]))
    }, where)
    const wrap = page.locator('.mc-button-badged')
    await wrap.scrollIntoViewIfNeeded()
    const drawn = await wrap
      .locator('.mc-badge-strip > .mc-badge')
      .evaluateAll((marks) =>
        marks.map((mark) => {
          const box = mark.getBoundingClientRect()
          // The centre and the top of its circle, which a clip would cut and
          // no neighbouring badge covers.
          return [
            [0.5, 0.5],
            [0.5, 0.12],
          ].every(([x, y]) =>
            mark.parentElement!.contains(
              document.elementFromPoint(
                box.left + box.width * x!,
                box.top + box.height * y!,
              ),
            ),
          )
        }),
      )
    expect(drawn).toEqual([true, true, true])
    await wrap.locator('.mc-badge-strip').hover()
    const open = wrap.locator('.mc-badge-panel')
    await expect
      .poll(() => open.evaluate((el) => getComputedStyle(el).visibility))
      .toBe('visible')
    const box = (await open.boundingBox())!
    const onTop = await page.evaluate(
      ([x, y]) =>
        document.elementFromPoint(x!, y!)?.closest('.mc-badge-panel') !== null,
      [box.x + box.width / 2, box.y + box.height / 2],
    )
    expect(onTop, 'the panel is on top').toBe(true)
  })

for (const layer of ['Dialog', 'Drawer'] as const)
  for (const how of ['focus', 'hover'] as const)
    test(`in a ${layer}, Escape closes the panel opened by ${how} and a second Escape closes the ${layer}`, async ({
      page,
      browserName,
    }) => {
      await page.evaluate((layer) => {
        const { ui, h, mount } = window.harness
        window.calls = []
        document.body.style.background = 'var(--mc-ground)'
        document.body.style.color = 'var(--mc-ink)'
        const badges: ButtonBadge[] = ['user-signature', 'hash-chain']
        return mount(
          h(
            'main',
            null,
            h(
              ui.Dialog,
              {
                side: layer === 'Dialog' ? undefined : 'end',
                open: true,
                title: 'Layer',
                onClose: () => window.calls.push(['close']),
              } as never,
              h('p', null, 'Body'),
              h(ui.Button, { badges }, 'Register'),
            ),
          ),
        )
      }, layer)
      const wrap = page.locator('.mc-button-badged')
      const open = wrap.locator('.mc-badge-panel')
      const visible = () =>
        open.evaluate((el) => getComputedStyle(el).visibility === 'visible')
      if (how === 'hover') await wrap.locator('.mc-badge-strip').hover()
      else {
        await page.getByRole('button', { name: 'Register' }).focus()
        await page.keyboard.press(tab(browserName))
        await page.keyboard.press(`Shift+${tab(browserName)}`)
        await page.getByRole('button', { name: 'Register' }).focus()
      }
      await expect.poll(visible).toBe(true)
      await page.keyboard.press('Escape')
      await expect.poll(visible).toBe(false)
      expect(await page.evaluate(() => window.calls)).toEqual([])
      await page.keyboard.press('Escape')
      await expect
        .poll(() => page.evaluate(() => window.calls))
        .toEqual([['close']])
    })

test('hovering the badges lights the KeyControl for a user signature only', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    document.body.style.background = 'var(--mc-ground)'
    document.body.style.color = 'var(--mc-ink)'
    return mount(
      h(
        'main',
        { style: { padding: '4rem' } },
        h(ui.Button, { badges: ['user-signature'] }, 'Mine'),
        h(ui.Button, { badges: ['org-signature'] }, 'Theirs'),
        h(ui.KeyControl, { state: 'ready' }),
      ),
    )
  })
  const lit = () =>
    page.locator('.mc-key-control-trigger').evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--mc-line-accent)'
      el.append(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      return getComputedStyle(el).boxShadow.includes(accent)
    })
  await page.mouse.move(1, 1)
  expect(await lit()).toBe(false)
  await page
    .locator('.mc-button-badged', {
      has: page.getByRole('button', { name: 'Mine' }),
    })
    .locator('.mc-badge-strip')
    .hover()
  await expect.poll(lit).toBe(true)
  await page.mouse.move(1, 1)
  await page
    .locator('.mc-button-badged', {
      has: page.getByRole('button', { name: 'Theirs' }),
    })
    .locator('.mc-badge-strip')
    .hover()
  await page.waitForTimeout(200)
  expect(await lit()).toBe(false)
})

test('the wrapper keeps layout set on it: a button fills a grid cell or a stretched column, takes its wrapper width and margin, and dims its badges when aria-disabled', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const style = document.createElement('style')
    style.textContent =
      '.t-wide{inline-size:20rem}.t-margin{margin-inline-start:3rem}'
    document.head.append(style)
    const badges: ButtonBadge[] = ['user-signature']
    return mount(
      h(
        'main',
        { style: { padding: '2rem', inlineSize: '30rem' } },
        h(
          'div',
          {
            id: 'grid',
            style: { display: 'grid', gridTemplateColumns: '18rem' },
          },
          h(ui.Button, { badges }, 'Grid'),
        ),
        h(
          'div',
          {
            id: 'column',
            style: {
              display: 'flex',
              flexDirection: 'column',
              inlineSize: '18rem',
            },
          },
          h(ui.Button, { badges }, 'Column'),
        ),
        h(
          'div',
          { id: 'wide' },
          h(ui.Button, { badges, wrapperClassName: 't-wide' }, 'Wide'),
        ),
        h(
          'div',
          { id: 'margin' },
          h(ui.Button, { badges, wrapperClassName: 't-margin' }, 'Margin'),
        ),
        h(
          'div',
          { id: 'aria' },
          h(ui.Button, { badges, 'aria-disabled': true }, 'Aria'),
        ),
      ),
    )
  })
  const width = (id: string) =>
    page
      .locator(`#${id} button`)
      .evaluate((el) => el.getBoundingClientRect().width)
  expect(await width('grid')).toBeCloseTo(288, 0)
  expect(await width('column')).toBeCloseTo(288, 0)
  expect(await width('wide')).toBeCloseTo(320, 0)
  const left = await page.evaluate(() => {
    const row = document.querySelector('#margin')!.getBoundingClientRect()
    const mark = document
      .querySelector('#margin .mc-button-badged')!
      .getBoundingClientRect()
    return mark.left - row.left
  })
  expect(left).toBeCloseTo(48, 0)
  expect(
    await page
      .locator('#aria .mc-badge-strip')
      .evaluate((el) => getComputedStyle(el).opacity),
  ).toBe('0.5')
})

test('the panel finds its place under a transformed ancestor', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const badges: ButtonBadge[] = ['user-signature', 'hash-chain']
    return mount(
      h(
        'main',
        { style: { padding: '8rem 2rem' } },
        h(
          'div',
          { style: { transform: 'translate(37px, 53px)' } },
          h(ui.Button, { badges }, 'Moved'),
        ),
      ),
    )
  })
  await page.locator('.mc-badge-strip').hover()
  const open = page.locator('.mc-badge-panel')
  await expect
    .poll(() => open.evaluate((el) => getComputedStyle(el).visibility))
    .toBe('visible')
  const gap = await page.evaluate(() => {
    const bar = document
      .querySelector('.mc-badge-strip')!
      .getBoundingClientRect()
    const box = document
      .querySelector('.mc-badge-panel')!
      .getBoundingClientRect()
    return Math.min(
      Math.abs(bar.top - box.bottom),
      Math.abs(box.top - bar.bottom),
    )
  })
  expect(gap).toBeLessThan(40)
})

test('Enter on the focused button closes its panel, runs its click, and the panel stays closed through a busy spell and a focus the page returns', async ({
  page,
  browserName,
}) => {
  await mount(page, { badgesHref: '#marks' })
  // The page's own click handler: it goes busy, then returns focus.
  await page.evaluate(() => {
    const el = document.querySelector<HTMLButtonElement>('.mc-button')!
    el.addEventListener('click', () => {
      el.setAttribute('aria-busy', 'true')
      el.disabled = true
      setTimeout(() => {
        el.disabled = false
        el.removeAttribute('aria-busy')
        el.focus()
        window.calls.push(['refocused'])
      }, 300)
    })
  })
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
  await page.keyboard.press('Enter')
  await expect.poll(() => shown(page)).toBe(false)
  await expect
    .poll(() => page.evaluate(() => window.calls.map(([c]) => c)))
    .toEqual(['press', 'refocused'])
  await page.waitForTimeout(200)
  expect(await shown(page)).toBe(false)
})

/** A badged button whose press goes busy and opens a ConfirmDialog; Continue
 *  ends the busy spell. With `after` the button is disabled while busy, so the
 *  dialog cannot return focus to it, and the page moves focus to a link after
 *  it. */
const mountDialogPress = (page: Page, after: boolean) =>
  page.evaluate((after) => {
    const { ui, h, mount } = window.harness
    window.calls = []
    let finish = () => {}
    const render = (open: boolean) =>
      mount(
        h(
          'main',
          { style: { padding: '4rem 1.5rem' } },
          h('a', { href: '#before' }, 'Before'),
          h(
            'p',
            null,
            h(
              ui.Button,
              {
                badges: ['user-signature', 'hash-chain'],
                onClick: (event: { currentTarget: HTMLButtonElement }) => {
                  const el = event.currentTarget
                  if (after) el.disabled = true
                  else el.setAttribute('aria-busy', 'true')
                  void render(true)
                  window.calls.push(['press'])
                  finish = () => {
                    void render(false)
                    if (after)
                      setTimeout(
                        () => document.getElementById('after')?.focus(),
                        50,
                      )
                    setTimeout(() => {
                      el.removeAttribute('aria-busy')
                      el.disabled = false
                      window.calls.push(['done'])
                    }, 400)
                  }
                },
              },
              'Register',
            ),
          ),
          h('a', { href: '#after', id: 'after' }, 'After'),
          h(ui.ConfirmDialog, {
            open,
            title: 'Before it signs',
            confirmLabel: 'Continue',
            onClose: () => void render(false),
            onConfirm: () => finish(),
            children: 'Your device will ask for your passkey.',
          }),
        ),
      )
    return render(false)
  }, after)

test('Enter on a button whose press opens a modal dialog keeps the panel closed through the busy spell, including the focus the dialog returns', async ({
  page,
  browserName,
}) => {
  await mountDialogPress(page, false)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.evaluate(() => {
    window.seen = []
    const watch = () => {
      const el = document.querySelector('.mc-badge-panel')!
      if (getComputedStyle(el).visibility === 'visible')
        window.seen.push(performance.now())
      if (!window.calls.some(([c]) => c === 'done'))
        requestAnimationFrame(watch)
    }
    watch()
  })
  await page.getByRole('button', { name: 'Continue' }).focus()
  await page.keyboard.press('Enter')
  await expect(button(page)).toBeFocused()
  await expect
    .poll(() => page.evaluate(() => window.calls.map(([c]) => c)))
    .toEqual(['press', 'done'])
  expect(
    await page.evaluate(() => window.seen.length),
    'the panel never shows while the press is busy',
  ).toBe(0)
})

test('When the dialog a press opened closes to another element, a later Tab back to the button opens the panel', async ({
  page,
  browserName,
}) => {
  await mountDialogPress(page, true)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: 'After' })).toBeFocused()
  await expect
    .poll(() => page.evaluate(() => window.calls.map(([c]) => c)))
    .toEqual(['press', 'done'])
  await page.keyboard.press(`Shift+${tab(browserName)}`)
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
})

test('In a Dialog around the button, focus moving to a sibling ends the press, so Shift+Tab back opens the panel', async ({
  page,
  browserName,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(
        'main',
        null,
        h(
          ui.Dialog,
          { open: true, title: 'Layer', onClose: () => {} } as never,
          h(
            ui.Button,
            {
              badges: ['user-signature', 'hash-chain'],
              onClick: (event: { currentTarget: HTMLButtonElement }) => {
                const el = event.currentTarget
                el.setAttribute('aria-busy', 'true')
                setTimeout(() => el.removeAttribute('aria-busy'), 400)
              },
            },
            'Register',
          ),
          h(ui.Button, { variant: 'secondary' }, 'Sibling'),
        ),
      ),
    )
  })
  await button(page).focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('button', { name: 'Sibling' })).toBeFocused()
  await expect(button(page)).not.toHaveAttribute('aria-busy', 'true')
  await page.keyboard.press(`Shift+${tab(browserName)}`)
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
})

/** A Dialog around a badged button whose press goes busy and mounts a nested
 *  Dialog among its children, a level of the one around it, then sits a
 *  sibling button after. */
const mountLevelPress = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    const render = (level: boolean) =>
      mount(
        h(
          'main',
          null,
          h(
            ui.Dialog,
            { open: true, title: 'Layer', onClose: () => {} } as never,
            h(
              ui.Button,
              {
                badges: ['user-signature', 'hash-chain'],
                onClick: (event: { currentTarget: HTMLButtonElement }) => {
                  const el = event.currentTarget
                  el.setAttribute('aria-busy', 'true')
                  void render(true)
                  window.calls.push(['press'])
                  setTimeout(() => {
                    el.removeAttribute('aria-busy')
                    window.calls.push(['done'])
                  }, 1200)
                },
              },
              'Register',
            ),
            h(ui.Button, { variant: 'secondary' }, 'Sibling'),
            h(
              ui.Dialog,
              {
                open: level,
                title: 'Before it signs',
                onClose: () => void render(false),
              } as never,
              h('p', null, 'Your device will ask for your passkey.'),
            ),
          ),
        ),
      )
    return render(false)
  })

test('In a Dialog around the button, a nested Dialog its press opens keeps the panel closed through the busy spell and the focus it returns', async ({
  page,
}) => {
  await mountLevelPress(page)
  await button(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Your device will ask')).toBeVisible()
  await page.evaluate(() => {
    window.seen = []
    const watch = () => {
      const el = document.querySelector('.mc-badge-panel')!
      if (getComputedStyle(el).visibility === 'visible')
        window.seen.push(performance.now())
      if (!window.calls.some(([c]) => c === 'done'))
        requestAnimationFrame(watch)
    }
    watch()
  })
  await page.keyboard.press('Escape')
  await expect(page.getByText('Your device will ask')).toBeHidden()
  await expect(button(page)).toBeFocused()
  await expect
    .poll(() => page.evaluate(() => window.calls.map(([c]) => c)))
    .toEqual(['press', 'done'])
  expect(
    await page.evaluate(() => window.seen.length),
    'the panel never shows while the press is busy',
  ).toBe(0)
})

test('After a nested Dialog closes, focus moving to a sibling and back opens the panel', async ({
  page,
  browserName,
}) => {
  await mountLevelPress(page)
  await button(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('Your device will ask')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(button(page)).toBeFocused()
  await expect
    .poll(() => page.evaluate(() => window.calls.map(([c]) => c)))
    .toEqual(['press', 'done'])
  await page.keyboard.press(tab(browserName))
  await expect(page.getByRole('button', { name: 'Sibling' })).toBeFocused()
  await page.keyboard.press(`Shift+${tab(browserName)}`)
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
})

test('Focus that falls to the page during a busy spell and then lands on another element ends the press, so Tab back opens the panel', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await button(page).evaluate((el) => {
    el.setAttribute('aria-busy', 'true')
    ;(el as HTMLButtonElement).click()
    ;(el as HTMLButtonElement).blur()
  })
  await page.getByRole('link', { name: 'Before' }).focus()
  await button(page).evaluate((el) => el.removeAttribute('aria-busy'))
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
})

test('Space and a pointer press also close the panel, and focus or the pointer returning to the badges opens it again', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect.poll(() => shown(page)).toBe(true)
  await page.keyboard.press('Space')
  await expect.poll(() => shown(page)).toBe(false)
  // Focus has gone elsewhere and comes back: it opens.
  await page.keyboard.press(tab(browserName))
  await page.keyboard.press(`Shift+${tab(browserName)}`)
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
  // The pointer returns to the badges, with the keyboard focus gone.
  await page.keyboard.press('Enter')
  await expect.poll(() => shown(page)).toBe(false)
  await button(page).evaluate((el) => el.blur())
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  await page.mouse.move(1, 1)
  await expect.poll(() => shown(page)).toBe(false)
  // A pointer press while the badges are hovered closes it too.
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  await button(page).click({ position: { x: 20, y: 20 } })
  await expect.poll(() => shown(page)).toBe(false)
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['press'],
    ['press'],
    ['press'],
  ])
})

test('focus that leaves for the page itself ends a press: Tab back to the button opens the panel', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await page.keyboard.press('Enter')
  await expect.poll(() => shown(page)).toBe(false)
  await page.mouse.click(5, 5)
  await expect(button(page)).not.toBeFocused()
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
})

test('a press made while focus is elsewhere, by script or by the mouse, leaves keyboard focus to open the panel', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await button(page).evaluate((el) => (el as HTMLButtonElement).click())
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
  await page.mouse.move(1, 1)
  await button(page).click({ position: { x: 20, y: 20 } })
  await expect.poll(() => shown(page)).toBe(false)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
  expect(await page.evaluate(() => window.calls)).toEqual([
    ['press'],
    ['press'],
  ])
})

test('the pointer on the badges ends a press, so focus opens the panel again after a busy blur and Escape closes it', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await page.keyboard.press('Enter')
  await expect.poll(() => shown(page)).toBe(false)
  await busyBlur(page)
  await strip(page).hover()
  await expect.poll(() => shown(page)).toBe(true)
  await page.mouse.move(1, 1)
  await expect.poll(() => shown(page)).toBe(false)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
  await page.keyboard.press('Escape')
  await expect.poll(() => shown(page)).toBe(false)
})

test('a busy blur while the window has lost focus ends the press, so Tab back to the button opens the panel', async ({
  page,
  browserName,
}) => {
  await mount(page)
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await page.keyboard.press('Enter')
  await expect.poll(() => shown(page)).toBe(false)
  await page.evaluate(() => {
    document.hasFocus = () => false
  })
  await busyBlur(page)
  await page.evaluate(() => {
    delete (document as { hasFocus?: unknown }).hasFocus
  })
  await page.getByRole('link', { name: 'Before' }).focus()
  await page.keyboard.press(tab(browserName))
  await expect(button(page)).toBeFocused()
  await expect.poll(() => shown(page)).toBe(true)
})

for (const [what, badge, gap, ground] of [
  ['keys cut their gaps', 'org-signature', '.mc-keys-gap', '.mc-keys-ground'],
  ['seal cuts its gap', 'org-seal', '.mc-seal-gap', '.mc-seal-ground'],
] as const)
  test(`an organization's ${what} in the badge's own ground, on a primary button and on an inverse one, in light, dark and forced colours`, async ({
    page,
  }) => {
    await page.evaluate((badge) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      return mount(
        h(
          'main',
          { style: { padding: '4rem 1.5rem', display: 'flex', gap: '2rem' } },
          h(ui.Button, { id: 'primary', badges: [badge] }, 'Sign'),
          h(
            'span',
            { style: { background: 'var(--mc-fill-solid)', padding: '1rem' } },
            h(
              ui.Button,
              { id: 'inverse', variant: 'inverse', badges: [badge] },
              'Sign',
            ),
          ),
        ),
      )
    }, badge)
    for (const [emulation, id] of [
      [{ colorScheme: 'light' }, 'primary'],
      [{ colorScheme: 'light' }, 'inverse'],
      [{ colorScheme: 'dark' }, 'primary'],
      [{ colorScheme: 'dark' }, 'inverse'],
      [{ forcedColors: 'active' }, 'primary'],
      [{ forcedColors: 'active' }, 'inverse'],
    ] as const) {
      await page.emulateMedia(emulation)
      const badgeEl = page
        .locator(`#${id}`)
        .locator('xpath=..')
        .locator('.mc-badge-strip .mc-badge')
      // Every gap's colour less the badge's own: empty when each is its ground.
      await expect
        .poll(() =>
          badgeEl.evaluate(
            (el, { gap, ground }) => {
              const back = getComputedStyle(el).backgroundColor
              const gaps = [
                ...[...el.querySelectorAll(gap)].map(
                  (p) => getComputedStyle(p).stroke,
                ),
                ...[...el.querySelectorAll(ground)].map(
                  (p) => getComputedStyle(p).fill,
                ),
              ]
              return gaps.length > 0 ? gaps.filter((c) => c !== back) : ['none']
            },
            { gap, ground },
          ),
        )
        .toEqual([])
    }
  })
