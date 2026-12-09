import { expect, test, type Page } from '@playwright/test'

/** Mounts a Checkbox in a 12rem container, with `style` on its label span. */
const mount = (page: Page, label: string, style?: Record<string, string>) =>
  page.evaluate(
    ({ label, style }) => {
      const { ui, h, mount } = window.harness
      return mount(
        h(
          'main',
          null,
          h(
            'div',
            { id: 'box', style: { width: '12rem', overflowX: 'auto' } },
            h(ui.Checkbox, { label: h('span', { id: 'label', style }, label) }),
          ),
        ),
      )
    },
    { label, style },
  )

const metrics = (page: Page) =>
  page.evaluate(() => {
    const box = document.getElementById('box')!
    const text = document.getElementById('label')!
    return {
      scrolls: box.scrollWidth > box.clientWidth,
      height: text.getBoundingClientRect().height,
      clipped: text.scrollWidth > text.clientWidth,
    }
  })

/** One word, so the only way for the label to fit is to break inside it. */
const word = 'Averyveryveryverylongnamewithnospacestobreakat'
const long =
  'A label much longer than the narrow container it sits in, which wraps'

test('a short label renders on one line', async ({ page }) => {
  await page.goto('/')
  await mount(page, 'Short')
  const m = await metrics(page)
  expect(m.scrolls).toBe(false)
  expect(m.height).toBeLessThan(30)
})

test('a long label wraps and the container does not scroll sideways', async ({
  page,
}) => {
  await page.goto('/')
  // `break-word`, unlike `anywhere`, leaves the word's min-content width
  // whole, so only the label's `min-width: 0` lets it shrink and wrap.
  await mount(page, word, { overflowWrap: 'break-word' })
  const m = await metrics(page)
  expect(m.scrolls).toBe(false)
  expect(m.height).toBeGreaterThan(40)
})

test('a nowrap label with an ellipsis is truncated', async ({ page }) => {
  await page.goto('/')
  await mount(page, long, {
    display: 'block',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  })
  const m = await metrics(page)
  expect(m.scrolls).toBe(false)
  expect(m.clipped).toBe(true)
})
