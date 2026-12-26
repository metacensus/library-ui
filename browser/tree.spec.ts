import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { runsAxe } from './review-desk'

type Fruit = { id: string; name: string; kids?: Fruit[] }

const nodes: Fruit[] = [
  {
    id: 'a',
    name: 'Alpha',
    kids: [
      { id: 'a1', name: 'Apple' },
      { id: 'a2', name: 'Avocado', kids: [{ id: 'a2x', name: 'Ash' }] },
    ],
  },
  { id: 'b', name: 'Beta', kids: [] },
  { id: 'c', name: 'Cherry' },
  { id: 'd', name: 'Ćelery' },
]

/** Mounts the Fruit tree with `props` between two inputs, which every engine
 *  tabs to, its expansion and selection logged to `window.calls`; `links`
 *  makes each node a link to `#<id>`, `select` turns selection on, `dir` sets
 *  the page's direction. */
const mount = (
  page: Page,
  props: object = {},
  { links = false, select = false, dir = 'ltr' } = {},
) =>
  page.evaluate(
    ({ nodes, props, links, select, dir }) => {
      const { ui, h, mount } = window.harness
      const calls: unknown[][] = (window.calls = [])
      return mount(
        h(
          'main',
          { dir },
          h('h1', null, 'Fruit'),
          h('input', { 'aria-label': 'Before' }),
          h(ui.Tree<Fruit>, {
            // A fresh tree each mount, so none keeps the last one's focus.
            key: Math.random(),
            label: 'Fruit',
            nodes,
            nodeKey: (n) => n.id,
            nodeLabel: (n) => n.name,
            nodeChildren: (n) => n.kids,
            onExpandedChange: (keys) => calls.push(['expanded', keys]),
            ...(links && { nodeLink: (n: Fruit) => ({ href: `#${n.id}` }) }),
            ...(select && {
              onSelectionChange: (key: string) => calls.push(['select', key]),
            }),
            ...props,
          }),
          h('input', { 'aria-label': 'After' }),
        ),
      )
    },
    { nodes, props, links, select, dir },
  )

const item = (page: Page, name: string) =>
  page.getByRole('treeitem', { name, exact: true })
const calls = (page: Page) => page.evaluate(() => window.calls)
const focused = (page: Page) =>
  page.evaluate(() => document.activeElement?.textContent)

/** Presses each key in turn, reading the focused node's name after each. */
const walk = async (page: Page, keys: string[]) => {
  const names = []
  for (const key of keys) {
    await page.keyboard.press(key)
    names.push(await focused(page))
  }
  return names
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('the tree is named, and each item says its level, set size and position, and a branch whether it is open', async ({
  page,
}) => {
  await mount(page, { defaultExpanded: ['a', 'a2'] })
  const tree = page.getByRole('tree', { name: 'Fruit' })
  await expect(tree.getByRole('treeitem')).toHaveCount(7)
  const says = async (name: string) => {
    const at = item(page, name)
    return Promise.all(
      ['aria-level', 'aria-setsize', 'aria-posinset', 'aria-expanded'].map(
        (a) => at.getAttribute(a),
      ),
    )
  }
  expect(await says('Alpha')).toEqual(['1', '4', '1', 'true'])
  expect(await says('Apple')).toEqual(['2', '2', '1', null])
  expect(await says('Avocado')).toEqual(['2', '2', '2', 'true'])
  expect(await says('Ash')).toEqual(['3', '1', '1', null])
  expect(await says('Beta')).toEqual(['1', '4', '2', 'false'])
  expect(await says('Cherry')).toEqual(['1', '4', '3', null])
  // Each open branch owns its group; no item says it is selected.
  await expect(tree).toMatchAriaSnapshot(`
    - tree "Fruit":
      - treeitem "Alpha" [expanded]:
        - group:
          - treeitem "Apple"
          - treeitem "Avocado" [expanded]:
            - group:
              - treeitem "Ash"
      - treeitem "Beta"
      - treeitem "Cherry"
      - treeitem "Ćelery"
  `)
  await expect(tree.locator('[aria-selected]')).toHaveCount(0)
  await expect(page.locator('[role=tree] svg[aria-hidden="true"]')).toHaveCount(
    3,
  )
  if (runsAxe(page))
    expect(
      (await new AxeBuilder({ page }).include('main').analyze()).violations,
    ).toEqual([])
})

test('a group keeps its id when a branch above it opens', async ({ page }) => {
  await mount(page, {
    nodes: [
      { id: 'x', name: 'Xigua', kids: [{ id: 'x1', name: 'Xoconostle' }] },
      { id: 'y', name: 'Yam', kids: [{ id: 'y1', name: 'Yuzu' }] },
    ],
    defaultExpanded: ['y'],
  })
  const owns = () => item(page, 'Yam').getAttribute('aria-owns')
  const before = await owns()
  await item(page, 'Xigua').locator('.mc-tree-chevron').click()
  await expect(item(page, 'Xoconostle')).toBeVisible()
  expect(await owns()).toBe(before)
  await expect(page.locator(`[id="${before}"]`)).toContainText('Yuzu')
})

test('the tree is one Tab stop, entering on the selected node, else the current, else the first, and then on the last one focused', async ({
  page,
}) => {
  const enters = async () => {
    await page.getByRole('textbox', { name: 'Before' }).focus()
    await page.keyboard.press('Tab')
    const name = await focused(page)
    await page.keyboard.press('Tab')
    await expect(page.getByRole('textbox', { name: 'After' })).toBeFocused()
    return name
  }
  await mount(page)
  expect(await enters()).toBe('Alpha')
  await mount(page, { current: 'c' })
  expect(await enters()).toBe('Cherry')
  await mount(page, { current: 'c', selected: 'b' })
  expect(await enters()).toBe('Beta')

  await mount(page)
  await item(page, 'Alpha').focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  expect(await enters()).toBe('Cherry')
  await expect(page.locator('[role=treeitem][tabindex="0"]')).toHaveCount(1)
})

test('↓ and ↑ move through the visible nodes, → opens a branch then enters it, ← closes it then goes to the parent, and Home and End go to the ends', async ({
  page,
}) => {
  await mount(page)
  await item(page, 'Alpha').focus()
  expect(
    await walk(page, [
      'ArrowDown',
      'ArrowDown',
      'ArrowDown',
      'ArrowDown',
      'ArrowUp',
      'Home',
      'ArrowRight',
    ]),
  ).toEqual(['Beta', 'Cherry', 'Ćelery', 'Ćelery', 'Cherry', 'Alpha', 'Alpha'])
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'true')
  expect(
    await walk(page, [
      'ArrowRight',
      'ArrowRight',
      'ArrowDown',
      'ArrowRight',
      'ArrowRight',
      'ArrowRight',
    ]),
  ).toEqual(['Apple', 'Apple', 'Avocado', 'Avocado', 'Ash', 'Ash'])
  // Opened and moved through by keyboard, it still passes axe.
  if (runsAxe(page))
    expect(
      (await new AxeBuilder({ page }).include('main').analyze()).violations,
    ).toEqual([])
  expect(
    await walk(page, ['End', 'Home', 'ArrowDown', 'ArrowDown', 'ArrowDown']),
  ).toEqual(['Ćelery', 'Alpha', 'Apple', 'Avocado', 'Ash'])
  expect(await walk(page, ['ArrowLeft', 'ArrowLeft', 'ArrowLeft'])).toEqual([
    'Avocado',
    'Avocado',
    'Alpha',
  ])
  await expect(item(page, 'Avocado')).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('ArrowLeft')
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'false')
  await expect(item(page, 'Apple')).toHaveCount(0)
  // An empty branch opens, and → then stays on it.
  await page.keyboard.press('ArrowDown')
  expect(await walk(page, ['ArrowRight', 'ArrowRight'])).toEqual([
    'Beta',
    'Beta',
  ])
  await expect(item(page, 'Beta')).toHaveAttribute('aria-expanded', 'true')
  expect(await calls(page)).toEqual([
    ['expanded', ['a']],
    ['expanded', ['a', 'a2']],
    ['expanded', ['a']],
    ['expanded', []],
    ['expanded', ['b']],
  ])
})

test('in a right-to-left page, ← opens and enters, and → closes and leaves', async ({
  page,
}) => {
  await mount(page, {}, { dir: 'rtl' })
  await item(page, 'Alpha').focus()
  expect(
    await walk(page, ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight']),
  ).toEqual(['Alpha', 'Apple', 'Alpha', 'Alpha'])
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'false')
})

test('a printable key jumps to the next node by its label, ignoring case and accents, and a typed run matches its whole text', async ({
  page,
}) => {
  await mount(page, { defaultExpanded: ['a'] })
  await item(page, 'Alpha').focus()
  // One key again steps through the nodes it starts, and a pause starts over.
  expect(await walk(page, ['a', 'a', 'a'])).toEqual([
    'Apple',
    'Avocado',
    'Alpha',
  ])
  await page.waitForTimeout(600)
  expect(await walk(page, ['c', 'c'])).toEqual(['Cherry', 'Ćelery'])
  await item(page, 'Alpha').focus()
  await page.waitForTimeout(600)
  await page.keyboard.type('ce')
  expect(await focused(page)).toBe('Ćelery')
  // A key no label starts with leaves focus where it is.
  await page.waitForTimeout(600)
  await page.keyboard.press('z')
  expect(await focused(page)).toBe('Ćelery')
})

test('aria-expanded follows a press on the chevron, and on the row while nothing selects; controlled, it shows only what it is given', async ({
  page,
}) => {
  await mount(page)
  await item(page, 'Alpha').locator('.mc-tree-chevron').click()
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'true')
  await expect(item(page, 'Alpha')).toBeFocused()
  await item(page, 'Avocado').click()
  await expect(item(page, 'Avocado')).toHaveAttribute('aria-expanded', 'true')
  await item(page, 'Alpha').locator('.mc-tree-chevron').click()
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'false')
  await item(page, 'Cherry').click()
  await expect(item(page, 'Cherry')).toBeFocused()
  // Enter on a branch opens it when nothing selects.
  await item(page, 'Beta').focus()
  await page.keyboard.press('Enter')
  await expect(item(page, 'Beta')).toHaveAttribute('aria-expanded', 'true')
  expect(await calls(page)).toEqual([
    ['expanded', ['a']],
    ['expanded', ['a', 'a2']],
    ['expanded', ['a2']],
    ['expanded', ['a2', 'b']],
  ])

  await mount(page, { expanded: ['a'] })
  await item(page, 'Alpha').locator('.mc-tree-chevron').click()
  await item(page, 'Apple').focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  expect(await calls(page)).toEqual([
    ['expanded', []],
    ['expanded', []],
  ])
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'true')
  await expect(item(page, 'Alpha')).toBeFocused()
})

test('with selection on, Space and Enter select, a click on a row selects it and its chevron opens it, and each item says whether it is selected', async ({
  page,
}) => {
  await mount(page, {}, { select: true })
  const tree = page.getByRole('tree')
  await expect(tree.locator('[aria-selected="false"]')).toHaveCount(4)
  await item(page, 'Beta').focus()
  await page.keyboard.press('Space')
  await expect(item(page, 'Beta')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(item(page, 'Cherry')).toHaveAttribute('aria-selected', 'true')
  await expect(item(page, 'Beta')).toHaveAttribute('aria-selected', 'false')
  await item(page, 'Alpha').click()
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'false')
  await item(page, 'Alpha').locator('.mc-tree-chevron').click()
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'true')
  await expect(tree.locator('[aria-selected="true"]')).toHaveCount(1)
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-selected', 'true')
  expect(await calls(page)).toEqual([
    ['select', 'b'],
    ['select', 'c'],
    ['select', 'a'],
    ['expanded', ['a']],
  ])

  // Controlled, it shows only the selection it is given.
  await mount(page, { selected: 'c' }, { select: true })
  await item(page, 'Beta').click()
  await expect(item(page, 'Cherry')).toHaveAttribute('aria-selected', 'true')
  await expect(item(page, 'Beta')).toHaveAttribute('aria-selected', 'false')
  expect(await calls(page)).toEqual([['select', 'b']])
})

test('the current node says aria-current="page", and only it', async ({
  page,
}) => {
  await mount(page, { current: 'a1', defaultExpanded: ['a'] }, { links: true })
  await expect(page.locator('[aria-current]')).toHaveCount(1)
  await expect(item(page, 'Apple')).toHaveAttribute('aria-current', 'page')
  if (runsAxe(page))
    expect(
      (await new AxeBuilder({ page }).include('main').analyze()).violations,
    ).toEqual([])
})

test('a link node is the anchor: Enter follows it, and its chevron opens it without following', async ({
  page,
}) => {
  await mount(page, {}, { links: true })
  await expect(page.getByRole('tree').locator('a')).toHaveCount(4)
  await expect(item(page, 'Alpha')).toHaveAttribute('href', '#a')
  await item(page, 'Alpha').locator('.mc-tree-chevron').click()
  await expect(item(page, 'Alpha')).toHaveAttribute('aria-expanded', 'true')
  expect(await page.evaluate(() => location.hash)).toBe('')
  await item(page, 'Apple').focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#a1')
  // Space on a link with selection off neither follows it nor scrolls.
  await item(page, 'Cherry').focus()
  await page.keyboard.press('Space')
  expect(await page.evaluate(() => location.hash)).toBe('#a1')
})

test('renderNode draws the row, told its state, and the label stays its name', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    return mount(
      h(ui.Tree<{ id: string; n: number }>, {
        label: 'Counts',
        nodes: [
          { id: 'x', n: 3 },
          { id: 'y', n: 0 },
        ],
        nodeKey: (c) => c.id,
        nodeLabel: (c) => `${c.id}, ${c.n} papers`,
        nodeChildren: (c) => (c.n ? [] : undefined),
        defaultExpanded: ['x'],
        selected: 'y',
        renderNode: (c, s) =>
          `${c.id} level ${s.level} ${s.expanded ? 'open' : 'shut'}${s.selected ? ' chosen' : ''}`,
      }),
    )
  })
  await expect(item(page, 'x, 3 papers')).toHaveText('x level 1 open')
  await expect(item(page, 'y, 0 papers')).toHaveText('y level 1 shut chosen')
})

test('an empty tree renders nothing', async ({ page }) => {
  await mount(page, { nodes: [] })
  await expect(page.getByRole('tree')).toHaveCount(0)
})

test('a row is at least 44px tall by default and 2rem compact, and a chevron’s toggle area is the row’s height and 2.75rem wide', async ({
  page,
}) => {
  const rows = () =>
    page
      .getByRole('treeitem')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
  await mount(page)
  for (const h of await rows()) expect(h).toBeGreaterThanOrEqual(44)
  const area = await item(page, 'Alpha')
    .locator('.mc-tree-chevron')
    .evaluate((el) => {
      const after = getComputedStyle(el, '::after')
      return [parseFloat(after.width), parseFloat(after.height)]
    })
  expect(area).toEqual([44, 44])
  await mount(page, { density: 'compact' })
  for (const h of await rows()) expect(h).toBeCloseTo(32, 0)
})

test('the current node and the selected one look unlike each other: a bar, its ink and weight, against a fill', async ({
  page,
}) => {
  await mount(page, { current: 'c', selected: 'd' }, { select: true })
  const look = (name: string) =>
    item(page, name).evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        bar: s.borderInlineStartColor,
        weight: s.fontWeight,
        fill: s.backgroundColor,
        ink: s.color,
      }
    })
  const [current, selected] = [await look('Cherry'), await look('Ćelery')]
  expect(current.weight).toBe('600')
  expect(selected.weight).not.toBe('600')
  expect(current.bar).not.toBe('rgba(0, 0, 0, 0)')
  expect(selected.fill).not.toBe('rgba(0, 0, 0, 0)')
  expect(current.fill).toBe('rgba(0, 0, 0, 0)')
  expect(current.ink).not.toBe(selected.ink)
})

test('the chevron turns over the move duration, at once under reduced motion or after a key, and a group shows at once', async ({
  page,
}) => {
  await mount(page)
  const chevron = item(page, 'Alpha').locator('.mc-tree-chevron .mc-icon')
  const duration = () =>
    chevron.evaluate((el) => getComputedStyle(el).transitionDuration)
  expect(await duration()).toBe('0.25s')
  await page.evaluate(() => document.documentElement.classList.add('still'))
  expect(await duration()).toBe('0s')
  await page.evaluate(() => document.documentElement.classList.remove('still'))
  await page.evaluate(() => new Function(window.harness.ui.displayScript)())
  await item(page, 'Alpha').focus()
  await page.keyboard.press('ArrowRight')
  expect(await duration()).toBe('0s')
  expect(
    await page
      .getByRole('group')
      .first()
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0)
})
