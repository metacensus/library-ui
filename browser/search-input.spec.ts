import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Mounts a SearchInput with `props`, between two stops, its `onChange` logged
 *  to `window.calls`. */
const mount = (page: Page, props: object = { label: 'Filter' }) =>
  page.evaluate((props) => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    mount(
      h(
        'main',
        null,
        h('h1', null, 'Search'),
        h('a', { href: '#' }, 'Before'),
        h(ui.SearchInput, {
          ...(props as { label: string }),
          onChange: (v: string) => calls.push([v]),
        }),
        h('a', { href: '#' }, 'After'),
      ),
    )
  }, props)

const box = (page: Page) => page.getByRole('searchbox')
const clear = (page: Page) => page.getByRole('button', { name: 'Clear search' })
const calls = (page: Page) => page.evaluate(() => window.calls)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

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

test('in an open Dialog, the first Escape clears and the second closes it', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    window.calls = []
    mount(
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
    mount(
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

test("a caller's onKeyDown that prevents Escape stops the clear", async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    const calls: unknown[][] = (window.calls = [])
    mount(
      h(ui.SearchInput, {
        label: 'Filter',
        defaultValue: 'ab',
        onChange: (v: string) => calls.push([v]),
        onKeyDown: (e: { key: string; preventDefault: () => void }) =>
          e.preventDefault(),
      }),
    )
  })
  await box(page).focus()
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveValue('ab')
  expect(await calls(page)).toEqual([])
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

test('the clear button draws a 24px icon', async ({ page }) => {
  await mount(page, { label: 'Filter', defaultValue: 'x' })
  const box = (await clear(page).locator('.mc-icon').boundingBox())!
  expect([box.width, box.height]).toEqual([24, 24])
})

test('an icon beside text is 1.25em, and stays on the line', async ({
  page,
}) => {
  await page.evaluate(() => {
    const { ui, h, mount } = window.harness
    mount(
      h(
        'p',
        { id: 'line', style: { fontSize: '20px' } },
        'Done ',
        h(ui.CheckIcon),
      ),
    )
  })
  const icon = page.locator('#line .mc-icon')
  const box = (await icon.boundingBox())!
  expect(box.width).toBeCloseTo(25, 1)
  expect(box.height).toBeCloseTo(25, 1)
  expect(await icon.evaluate((el) => getComputedStyle(el).display)).toBe(
    'inline-block',
  )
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

const ring = (page: Page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.activeElement!)
    return [s.outlineStyle, s.outlineWidth]
  })

test('with text, the focus ring shows on the input and the button, and axe passes in light and dark', async ({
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
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
