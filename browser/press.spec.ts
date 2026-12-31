import { expect, test, type Locator, type Page } from './shared'
import { drawn } from './rules/contrast'
import { focusByKeyboard } from './rules/ring'
import { transitions, whole } from './rules/motion'

/** Mounts a control for each selector the Press block answers, a disabled
 *  Button and a toggled-on IconButton and Button; a SourceRef, a badge panel's link, a plain expanded
 *  Button, a table cell's, a checklist's and a contributor's links, and the
 *  review's rings are drawn by their classes, which the Press block and
 *  pdf.css read. */
const mount = (page: Page) =>
  page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const options = [
      { value: 'day', label: 'Day' },
      { value: 'week', label: 'Week' },
    ]
    const section = (label: string) => ({ href: '#rail', label })
    return mount(
      h(
        'main',
        null,
        h(ui.Header, { homeHref: '#home' }),
        h(
          'div',
          { style: { width: '20rem' } },
          h(ui.PageHeader, {
            title: 'Topic',
            breadcrumb: [
              { href: '#studies', label: 'Studies' },
              { href: '#wave', label: 'Wave' },
              { href: '#topic', label: 'Topic' },
            ],
          }),
        ),
        h(ui.Button, null, 'Save'),
        h(ui.Button, { danger: true }, 'Delete'),
        h(ui.Button, { disabled: true }, 'Off'),
        h(ui.Button, { variant: 'secondary' }, 'Draft'),
        h(ui.Button, { variant: 'text' }, 'Skip'),
        h(ui.IconButton, { icon: h(ui.PlusIcon), label: 'Add' }),
        h(ui.IconButton, { icon: h(ui.PlusIcon), label: 'Pin', pressed: true }),
        h(ui.Button, { variant: 'secondary', 'aria-pressed': true }, 'Bold'),
        h('div', { style: { background: 'var(--mc-fill-solid)' } }, [
          h(ui.Button, { key: 'join', variant: 'inverse' }, 'Join'),
        ]),
        h(
          'button',
          {
            className: 'mc-button mc-button-secondary',
            'aria-expanded': false,
          },
          'More',
        ),
        h(ui.Choice, { look: 'pills', label: 'Only show', options }),
        h(ui.Choice, {
          look: 'segments',
          label: 'Span',
          name: 'span',
          options,
        }),
        h(ui.Choice, { label: 'Pick one', name: 'pick', options }),
        h(ui.CreateButton, { label: 'New topic', onPress: () => {} }),
        h(ui.Chip, { id: 'tag', onRemove: () => {} }, 'Survey'),
        h(ui.Menu, {
          trigger: 'Actions',
          items: [{ id: 'copy', label: 'Copy' }],
        }),
        h(ui.ValueControl, {
          name: 'Scope',
          value: 'Whole study',
          children: h('p', null, 'Pick a scope.'),
        }),
        h(ui.KeyControl, { state: 'ready' }),
        h(ui.Tree<{ id: string }>, {
          label: 'Fruit',
          nodes: [{ id: 'Apple' }],
          nodeKey: (n) => n.id,
          nodeLabel: (n) => n.id,
          nodeChildren: () => undefined,
        }),
        h(ui.Nav, { links: [{ href: '#nav', label: 'Research' }] }),
        h(ui.Rail, { sections: [section('Topics'), section('Votes')] }),
        h(ui.Tabs, {
          label: 'Pages',
          links: [
            { href: '#a', label: 'Page A', current: true },
            { href: '#b', label: 'Page B' },
          ],
        }),
        h(ui.Tabs, {
          label: 'Views',
          panels: [
            { value: 'one', label: 'View one', panel: 'First' },
            { value: 'two', label: 'View two', panel: 'Second' },
          ],
        }),
        h(
          'nav',
          { className: 'mc-section-bar', 'aria-label': 'Sections' },
          h('a', { href: '#methods' }, 'Methods'),
        ),
        h(ui.Disclosure, {
          label: 'More options',
          children: h('p', null, 'Inside'),
        }),
        h(
          ui.Card,
          { title: 'Wave 3', level: 2, collapsible: true },
          h('p', null, 'Body'),
        ),
        h(
          ui.Card,
          { title: 'Wave 4', level: 2, href: '#wave-4' },
          h('p', null, 'Body'),
        ),
        h(ui.Combobox<{ id: string }>, {
          'aria-label': 'Topic',
          items: [{ id: 'Dosing' }, { id: 'Warfarin' }],
          itemKey: (t) => t.id,
          itemLabel: (t) => t.id,
        }),
        h(ui.DataTable<{ id: string }>, {
          label: 'Waves',
          rows: [{ id: 'one' }, { id: 'two' }],
          columns: [{ key: 'id', header: 'Wave', sortable: true }],
          rowKey: (row) => row.id,
          onOpen: () => {},
          detail: () => h('p', null, 'Detail'),
        }),
        h(
          ui.Prose,
          null,
          h('p', null, h('a', { href: '#prose' }, 'a prose link')),
        ),
        h(ui.EntityRef, {
          href: '#task',
          kind: 'Task',
          children: 'Clean the data',
        }),
        h('button', { type: 'button', className: 'mc-source-ref' }, 'a source'),
        h('a', { href: '#badges', className: 'mc-badge-link' }, 'See all'),
        h(
          'table',
          { className: 'mc-table' },
          h(
            'tbody',
            null,
            h('tr', null, h('td', null, h('a', { href: '#cell' }, 'a cell'))),
          ),
        ),
        h(
          'span',
          { className: 'mc-checklist-label' },
          h('a', { href: '#step' }, 'a step'),
        ),
        h(
          'p',
          { className: 'mc-contributor-name' },
          h('a', { href: '#person' }, 'a contributor'),
        ),
        h('div', { className: 'mc-audit-work', tabIndex: 0 }, 'The work'),
        h('p', { className: 'mc-review-subject', tabIndex: 0 }, 'Subject'),
        h(
          'svg',
          { width: 20, height: 20 },
          h(
            'g',
            { className: 'mc-pdf-mark', tabIndex: 0 },
            h('path', { className: 'mc-pdf-ring', d: 'M1 1h18v18H1z' }),
          ),
        ),
        h(
          ui.Footer,
          { homeHref: '#home' },
          h('a', { href: '#terms' }, 'Terms'),
        ),
      ),
    )
  })

const scale = (control: Locator) =>
  control.evaluate((el) => getComputedStyle(el).scale)

/** Resolves once every transition running on `control` has finished, so a
 *  scale read after it is where the transition settled, not a frame on its
 *  way there. */
const transitioned = (control: Locator) =>
  control.evaluate((el) =>
    Promise.all(el.getAnimations().map(({ finished }) => finished)).then(
      () => {},
    ),
  )

/** Presses `control` and resolves with its scale once its transition has
 *  settled, the button still held. */
const held = async (page: Page, control: Locator, expected: string) => {
  await control.scrollIntoViewIfNeeded()
  const box = (await control.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await transitioned(control)
  await expect
    .poll(() => scale(control), { timeout: 2000 })
    .toBe(expected)
    // eslint-disable-next-line no-restricted-syntax -- a scale that stays put times the poll out, which the next check reads
    .catch(() => {})
  // A scale that should stay put gets the transition's time to move.
  if (expected !== '0.97') await page.waitForTimeout(200)
  const got = await scale(control)
  await page.mouse.up()
  return got
}

const pressable = (page: Page) => [
  page.getByRole('button', { name: 'Save' }),
  page.getByRole('button', { name: 'Add' }),
  page.locator('.mc-pill').first(),
  page.locator('.mc-segment').first(),
  page.getByRole('button', { name: 'New topic' }),
  page.locator('.mc-chip-remove'),
]

test.beforeEach(async ({ page }) => {
  await mount(page)
})

test('a press gives each control to 0.97 over the press duration, and lets go on release', async ({
  page,
}) => {
  for (const control of pressable(page)) {
    expect((await transitions(control)).scale).toBe(120)
    expect(await held(page, control, '0.97')).toBe('0.97')
    await expect.poll(() => scale(control)).toBe('none')
  }
})

test('a press gives a linked Card to 0.99', async ({ page }) => {
  expect(await held(page, page.locator('.mc-card-linked'), '0.99')).toBe('0.99')
})

test('a disabled Button, and a trigger whose panel is placed from its box, do not give', async ({
  page,
}) => {
  const off = page.getByRole('button', { name: 'Off' })
  expect(await held(page, off, 'none')).toBe('none')
  const trigger = page.getByRole('button', { name: 'Actions' })
  expect(await held(page, trigger, 'none')).toBe('none')
})

test('under reduced motion, by the OS or by `still`, a press leaves the scale as it is', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const control of pressable(page))
    expect(await held(page, control, '1')).toBe('1')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.evaluate(() => document.documentElement.classList.add('still'))
  for (const control of pressable(page))
    expect(await held(page, control, '1')).toBe('1')
})

/** The fill, ink and border `control` draws at rest, under the pointer and
 *  held, and its box at rest and held; the pointer goes to `at`, the control
 *  unless set. */
const answer = async (page: Page, control: Locator, at = control) => {
  await at.scrollIntoViewIfNeeded()
  await page.mouse.move(0, 0)
  const read = async () => {
    const [ink, line] = await drawn(control, ['color', 'border-top-color'])
    return {
      fill: await control.evaluate(
        (el) => getComputedStyle(el).backgroundColor,
      ),
      ink,
      line,
    }
  }
  const rest = await read()
  const box = (await at.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await transitioned(control)
  const hovered = await read()
  await page.mouse.down()
  await transitioned(control)
  const pressed = await read()
  const heldBox = (await control.boundingBox())!
  await page.mouse.up()
  await page.keyboard.press('Escape')
  return { rest, hovered, pressed, box, heldBox }
}

/** The chrome's controls and the links this file mounts by class, each
 *  answering hover and press as the Footer lockup does. */
const chrome = (page: Page): [string, Locator][] => [
  ['header lockup', page.locator('.mc-header-home')],
  ['crumb', page.getByRole('link', { name: 'Studies' })],
  ['crumbs more', page.locator('.mc-page-header-crumbs-more')],
  ['footer link', page.getByRole('link', { name: 'Terms' })],
  ['cell link', page.getByRole('link', { name: 'a cell' })],
  ['checklist link', page.getByRole('link', { name: 'a step' })],
  ['contributor link', page.getByRole('link', { name: 'a contributor' })],
]

// The Press block's controls take three tests: read in one, they outlast the
// test timeout on a loaded runner.
test('each fill the Press block holds goes a step past its hover on a press', async ({
  page,
}) => {
  const fills: [string, Locator][] = [
    ['primary', page.getByRole('button', { name: 'Save' })],
    ['danger', page.getByRole('button', { name: 'Delete' })],
    ['secondary', page.getByRole('button', { name: 'Draft' })],
    ['text', page.getByRole('button', { name: 'Skip' })],
    ['icon', page.getByRole('button', { name: 'Add' })],
    ['inverse', page.getByRole('button', { name: 'Join' })],
    ['plain expanded', page.getByRole('button', { name: 'More', exact: true })],
    ['pill', page.locator('.mc-pill').first()],
    ['segment', page.locator('.mc-segment').nth(1)],
    ['chip remove', page.locator('.mc-chip-remove')],
    ['menu trigger', page.getByRole('button', { name: 'Actions' })],
    ['value control', page.locator('.mc-value-control-trigger')],
    ['key control', page.locator('.mc-key-control-trigger')],
    ['tree item', page.locator('.mc-tree-item')],
    ['disclosure', page.locator('.mc-disclosure-summary')],
    ['card fold', page.locator('.mc-card-fold > .mc-card-head')],
  ]
  for (const [name, control] of fills) {
    const { hovered, pressed } = await answer(page, control)
    expect(pressed.fill, name).not.toBe(hovered.fill)
  }
})

test('each link the Press block holds lights by half its press fill under the pointer, and by all of it on a press', async ({
  page,
}) => {
  const links: [string, Locator][] = [
    ['prose', page.getByRole('link', { name: 'a prose link' })],
    ['entity ref', page.locator('.mc-entity-ref')],
    ['source ref', page.locator('.mc-source-ref')],
    ['badge link', page.locator('.mc-badge-link')],
    ['footer lockup', page.locator('.mc-footer-brand > a')],
    ...chrome(page),
  ]
  for (const [name, control] of links) {
    const { rest, hovered, pressed } = await answer(page, control)
    expect(hovered.fill, name).not.toBe(rest.fill)
    expect(pressed.fill, name).not.toBe(hovered.fill)
  }
})

test('a nav link, a rail link and a tab the Press block holds are lit on a press', async ({
  page,
}) => {
  const lit: [string, Locator][] = [
    ['nav link', page.locator('.mc-nav-links a')],
    ['rail link', page.locator('.mc-rail-links a').nth(1)],
    ['tab link', page.getByRole('link', { name: 'Page B' })],
    ['section-bar link', page.getByRole('link', { name: 'Methods' })],
    ['tab', page.getByRole('tab', { name: 'View two' })],
  ]
  for (const [name, control] of lit) {
    const [accent] = await drawn(control, ['var(--mc-ink-accent)'])
    const { rest, pressed } = await answer(page, control)
    expect(rest.ink, name).not.toEqual(accent)
    expect(pressed.ink, name).toEqual(accent)
  }
})

test("a toggled-on Button, a Disclosure summary, a Choice row, a Combobox option, and a table's toggle, sort header and openable row each answer hover, and press a step past it", async ({
  page,
}) => {
  const row = page.locator('.mc-data-table tbody tr', { hasText: 'two' })
  const controls: [string, Locator, Locator?][] = [
    ['toggled icon', page.getByRole('button', { name: 'Pin' })],
    ['toggled button', page.getByRole('button', { name: 'Bold' })],
    ['disclosure', page.locator('.mc-disclosure-summary')],
    [
      'choice row',
      page.locator('.mc-choice-input').first(),
      page.locator('.mc-choice > span').first(),
    ],
    ['sort header', page.getByRole('columnheader', { name: 'Wave' })],
    ['openable row', row.locator('.mc-data-table-lead')],
    ['table toggle', row.locator('.mc-data-table-toggle')],
  ]
  for (const [name, control, at] of controls) {
    const { rest, hovered, pressed } = await answer(page, control, at)
    expect(hovered, name).not.toEqual(rest)
    expect(pressed.fill, name).not.toBe(hovered.fill)
  }
  await page.getByRole('combobox', { name: 'Topic' }).focus()
  await page.keyboard.press('ArrowDown')
  await whole(page.locator('.mc-combobox-panel'))
  const { rest, hovered, pressed } = await answer(
    page,
    page.getByRole('option', { name: 'Warfarin' }),
  )
  expect(hovered, 'combobox option').not.toEqual(rest)
  expect(pressed.fill, 'combobox option').not.toBe(hovered.fill)
})

test('at 375px the nav menu gives and darkens under a press', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const menu = page.locator('.mc-nav-menu').first()
  const { hovered, pressed } = await answer(page, menu)
  expect(pressed.fill).not.toBe(hovered.fill)
  expect(await held(page, menu, '0.97')).toBe('0.97')
})

test('a press darkens the fill a step past its hover under `still`', async ({
  page,
}) => {
  await page.evaluate(() => document.documentElement.classList.add('still'))
  const { hovered, pressed } = await answer(
    page,
    page.getByRole('button', { name: 'Delete' }),
  )
  expect(pressed.fill).not.toBe(hovered.fill)
})

test('a trigger keeps its size and darkens under a press', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Actions' })
  const { hovered, pressed, box, heldBox } = await answer(page, trigger)
  expect(pressed.fill).not.toBe(hovered.fill)
  expect(heldBox).toEqual(box)
})

test('a section-bar link is a 24px target at least, and draws the one ring inside the bar', async ({
  page,
}) => {
  const link = page.getByRole('link', { name: 'Methods' })
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24)
  await focusByKeyboard(link)
  await expect
    .poll(() =>
      link.evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.outlineStyle, s.outlineWidth, s.outlineOffset]
      }),
    )
    .toEqual(['solid', '2px', '-2px'])
})

test('an inverse Button draws its ring in its own fill, not the accent', async ({
  page,
}) => {
  const join = page.getByRole('button', { name: 'Join' })
  await focusByKeyboard(join)
  await expect(join).toHaveCSS('outline-style', 'solid')
  const [ring, fill] = await drawn(join, [
    'outline-color',
    'var(--mc-fill-inverse)',
  ])
  expect(ring).toEqual(fill)
})

test('each link in the chrome, a cell, a checklist and a contributor name, and the review rings draw the ring the `--mc-focus-*` tokens set', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { style } = document.documentElement
    style.setProperty('--mc-focus-width', '3px')
    style.setProperty('--mc-focus-color', 'rgb(0, 128, 0)')
    style.setProperty('--mc-focus-offset', '5px')
  })
  const outside: [string, Locator][] = [
    ['footer lockup', page.locator('.mc-footer-brand > a')],
    ...chrome(page),
    ['review subject', page.locator('.mc-review-subject')],
  ]
  const ring = (control: Locator) =>
    control.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset]
    })
  for (const [name, control] of outside) {
    await focusByKeyboard(control)
    expect(await ring(control), name).toEqual([
      'solid',
      '3px',
      'rgb(0, 128, 0)',
      '5px',
    ])
  }
  const work = page.locator('.mc-audit-work')
  await focusByKeyboard(work)
  expect(await ring(work), 'audit work').toEqual([
    'solid',
    '3px',
    'rgb(0, 128, 0)',
    '-5px',
  ])
  await focusByKeyboard(page.locator('.mc-pdf-mark'))
  expect(
    await page.locator('.mc-pdf-ring').evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.stroke, s.strokeWidth]
    }),
    'pdf mark',
  ).toEqual(['rgb(0, 128, 0)', '3px'])
})
