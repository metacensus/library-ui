import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { focusByKeyboard } from './rules/ring'

const message = `Here is the **comparison** with a *note*, \`code\` and [the source](https://example.com/source).

- Apple
  - Arm A
- Banana

| Group | Count |
| :-- | --: |
| Group 1 | 4 |
| Group 2 | 6 |

\`\`\`
let fruit = halve(base)
\`\`\``

const mount = async (page: Page, source: string, width = 'auto') => {
  await page.goto('/')
  await page.evaluate(
    ({ source, width }) => {
      const { ui, h, mount } = window.harness
      document.body.style.background = 'var(--mc-ground)'
      return mount(
        h(
          'main',
          { style: { inlineSize: width } },
          h('h1', null, 'Markdown'),
          h(ui.Markdown, null, source),
        ),
      )
    },
    { source, width },
  )
  await expect(page.locator('.mc-markdown')).toBeVisible()
}

test('every element draws in compact Prose, with a hairline-ruled table and a filled code', async ({
  page,
}) => {
  await mount(page, message)
  const md = page.locator('.mc-markdown')
  const style = (selector: string, props: string[]) =>
    md
      .locator(selector)
      .first()
      .evaluate(
        (el, props) =>
          Object.fromEntries(
            props.map((p) => [p, getComputedStyle(el).getPropertyValue(p)]),
          ),
        props,
      )
  expect(await style(':scope', ['font-size', 'line-height'])).toEqual({
    'font-size': '14px',
    'line-height': '21px',
  })
  for (const selector of ['strong', 'em', 'ul ul', 'table', 'pre code'])
    await expect(md.locator(selector).first()).toBeVisible()
  const rules = ['border-bottom-width', 'border-top-width', 'border-left-width']
  for (const cell of ['th', 'td']) {
    expect(await style(cell, rules)).toEqual({
      'border-bottom-width': '1px',
      'border-top-width': '0px',
      'border-left-width': '0px',
    })
  }
  const [hairline, fill] = await md.evaluate((el) => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--mc-hairline)'
    probe.style.backgroundColor = 'var(--mc-surface)'
    el.append(probe)
    const out = [
      getComputedStyle(probe).color,
      getComputedStyle(probe).backgroundColor,
    ]
    probe.remove()
    return out
  })
  expect(
    (await style('td', ['border-bottom-color']))['border-bottom-color'],
  ).toBe(hairline)
  expect((await style('pre', ['background-color']))['background-color']).toBe(
    fill,
  )
  expect(
    (await style('p code', ['background-color']))['background-color'],
  ).toBe(fill)
})

test('an entity draws as its character and a raw tag stays text', async ({
  page,
}) => {
  await mount(page, 'A &amp; B &lt; C <b>Arm A</b>')
  const md = page.locator('.mc-markdown')
  await expect(md).toContainText('A & B < C <b>Arm A</b>')
  expect(await md.locator('b').count()).toBe(0)
})

test('headings in compact prose stay at its scale', async ({ page }) => {
  await mount(page, '# One\n\n## Two\n\n### Three\n\n###### Six\n\nBody')
  const sizes = await page
    .locator('.mc-markdown')
    .evaluate((el) =>
      ['h1', 'h2', 'h3', 'h6', 'p'].map(
        (tag) => getComputedStyle(el.querySelector(tag)!).fontSize,
      ),
    )
  // 14px prose: the h3 step is 1.25em, the h4 step is 1em.
  expect(sizes).toEqual(['17.5px', '17.5px', '14px', '14px', '14px'])
})

test('raw HTML and an unsafe link never reach the DOM as live elements', async ({
  page,
}) => {
  const violations: string[] = []
  await page.exposeFunction('report', (v: string) => violations.push(v))
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (e) =>
      (window as unknown as { report(v: string): void }).report(
        e.violatedDirective,
      ),
    ),
  )
  await mount(
    page,
    '<script>window.hit = 1</script> <img src=x onerror="window.hit = 1"> [bad](javascript:window.hit=1)',
  )
  const md = page.locator('.mc-markdown')
  expect(await md.locator('script, img, a').count()).toBe(0)
  await expect(md).toContainText('<script>')
  await expect(md).toContainText('bad')
  expect(await page.evaluate(() => 'hit' in window)).toBe(false)
  expect(violations).toEqual([])
})

test('a safe link opens outside the page and shows a focus ring on the keyboard', async ({
  page,
}) => {
  await mount(page, message)
  const link = page.locator('.mc-markdown a')
  await expect(link).toHaveAttribute('target', '_blank')
  expect(await link.getAttribute('rel')).toContain('noopener')
  // WebKit's Tab skips links.
  await focusByKeyboard(link)
  await expect(link).toBeFocused()
  expect(
    await link.evaluate((el) => {
      const s = getComputedStyle(el)
      return [s.outlineStyle, s.outlineWidth]
    }),
  ).toEqual(['solid', '2px'])
})

test('a table wider than a 375 px screen scrolls inside itself', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  const cells = Array.from({ length: 8 }, (_, i) => `Column number ${i}`)
  await mount(
    page,
    [
      `| ${cells.join(' | ')} |`,
      `| ${cells.map(() => '--').join(' | ')} |`,
      `| ${cells.map((c) => `${c} value`).join(' | ')} |`,
    ].join('\n'),
  )
  const [scroll, client] = await page
    .locator('.mc-markdown table')
    .evaluate((el) => [el.scrollWidth, el.clientWidth])
  expect(scroll).toBeGreaterThan(client!)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
})

test('a paragraph fills a narrow container rather than the 68ch measure', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 800 })
  await mount(page, 'word '.repeat(80), '1000px')
  const [width, measure] = await page
    .locator('.mc-markdown p')
    .evaluate((el) => {
      const probe = document.createElement('div')
      probe.style.inlineSize = '68ch'
      el.append(probe)
      const measure = probe.getBoundingClientRect().width
      probe.remove()
      return [el.getBoundingClientRect().width, measure] as const
    })
  expect(width).toBeGreaterThan(measure + 50)
})

test('axe finds nothing in light or dark', async ({ page }) => {
  await mount(page, message)
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
})
