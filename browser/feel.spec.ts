import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import {
  balancedHeadings,
  focusRings,
  prettyProse,
  proportionalFigures,
  selectableControls,
  uncontainedScrollers,
  unbreakableText,
} from './rules/feel'

const mount = (page: Page, html: string) =>
  page.evaluate((html) => {
    document.getElementById('root')!.innerHTML = html
  }, html)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

const box = (style: string, attributes = '') =>
  `<div id="box" ${attributes} style="overflow:auto;height:20px;${style}"><div style="height:100px"></div></div>`

test('an overflow:auto box that hands its overscroll on is named, and passes once it contains', async ({
  page,
}) => {
  await mount(page, box(''))
  expect(await uncontainedScrollers(page)).toEqual(['div#box'])
  await mount(page, box('overscroll-behavior:contain'))
  expect(await uncontainedScrollers(page)).toEqual([])
})

test('a scroller that contains one axis and overflows on the other is named', async ({
  page,
}) => {
  const strip = (style: string) =>
    `<div id="strip" style="overflow:auto;width:50px;height:50px;${style}"><div style="width:200px;height:200px"></div></div>`
  await mount(page, strip('overscroll-behavior-x:contain'))
  expect(await uncontainedScrollers(page)).toEqual(['div#strip'])
  await mount(page, strip('overscroll-behavior-x:contain;overflow-y:hidden'))
  expect(await uncontainedScrollers(page)).toEqual([])
})

test('a scroller inside a before half is left alone', async ({ page }) => {
  await mount(page, `<section data-before>${box('')}</section>`)
  expect(await uncontainedScrollers(page)).toEqual([])
})

test('a details whose content scrolls and hands its overscroll on is named', async ({
  page,
}) => {
  const fold = (style: string) =>
    `<style>#fold::details-content{overflow:auto;${style}}</style><details id="fold" open><summary>Open</summary>Content</details>`
  await mount(page, fold(''))
  expect(await uncontainedScrollers(page)).toEqual([
    'details#fold::details-content',
  ])
  await mount(page, fold('overscroll-behavior:contain'))
  expect(await uncontainedScrollers(page)).toEqual([])
})

const button = (style: string, attributes = '') =>
  `<button id="b" class="mc-button mc-button-primary" ${attributes} style="${style}">Go</button>`

test('a control that draws no ring under keyboard focus is named, and passes once it draws the library ring', async ({
  page,
}) => {
  await mount(page, button('outline:none'))
  expect((await focusRings(page)).unringed).toEqual([
    expect.stringMatching(/^button#b\b.*\(0 rings\)$/),
  ])
  await mount(page, button(''))
  expect((await focusRings(page)).unringed).toEqual([])
})

test('a control in a before half is left out of the ring walk', async ({
  page,
}) => {
  await mount(page, `<section data-before>${button('outline:none')}</section>`)
  expect((await focusRings(page)).unringed).toEqual([])
})

test('a ring that a scroller cuts off is named, and passes once it sits inside', async ({
  page,
}) => {
  const strip = (style: string) =>
    `<div style="overflow:auto;width:120px;height:44px"><button id="b" class="mc-button mc-button-primary" style="display:block;width:120px;height:44px;${style}">Go</button></div>`
  await mount(page, strip(''))
  expect((await focusRings(page)).clipped).toEqual([
    expect.stringMatching(/^button#b.* in div/),
  ])
  await mount(page, strip('outline-offset:var(--mc-focus-inset)'))
  expect((await focusRings(page)).clipped).toEqual([])
})

test('a control whose label can be selected is named, and passes once it cannot', async ({
  page,
}) => {
  const tab = (style: string) =>
    `<div id="t" role="tab" style="${style}">Tab</div>`
  await mount(page, tab('user-select:text'))
  expect(await selectableControls(page)).toEqual(['div#t < '])
  await mount(page, tab('user-select:none'))
  expect(await selectableControls(page)).toEqual([])
})

test('a visually hidden control has no label to select, and a visible icon button is walked', async ({
  page,
}) => {
  await mount(
    page,
    `<button id="hidden" aria-label="Dismiss" style="position:absolute;width:1px;height:1px;clip:rect(0,0,0,0)"></button>
<button id="icon" aria-label="Close" style="width:24px;height:24px"></button>`,
  )
  expect(await selectableControls(page)).toEqual(['button#icon < '])
})

test('a lone count in proportional figures is named, and passes once it is tabular', async ({
  page,
}) => {
  const count = (style: string) => `<span id="n" style="${style}">1,284</span>`
  await mount(page, count('font-variant-numeric:normal'))
  expect(await proportionalFigures(page)).toEqual(['span#n "1,284" < '])
  await mount(page, count('font-variant-numeric:tabular-nums'))
  expect(await proportionalFigures(page)).toEqual([])
})

test('a heading that computes wrap is named, one line or several, and passes once it balances', async ({
  page,
}) => {
  const heading = (style: string) =>
    `<div style="width:120px"><h2 id="h" style="${style}">Short</h2></div>`
  await mount(page, heading('text-wrap:wrap'))
  expect(await balancedHeadings(page)).toEqual(['h2#h < '])
  await mount(page, heading('text-wrap:balance'))
  expect(await balancedHeadings(page)).toEqual([])
  await mount(
    page,
    '<div style="width:120px"><h2 id="h" style="text-wrap:wrap">A long heading that wraps onto lines</h2></div>',
  )
  expect(await balancedHeadings(page)).toEqual(['h2#h < '])
})

test('a role=heading is named like a heading element', async ({ page }) => {
  await mount(
    page,
    '<div id="r" role="heading" aria-level="2" style="text-wrap:wrap">Title</div>',
  )
  expect(await balancedHeadings(page)).toEqual(['div#r < '])
})

test('a heading in a before half is left out of the heading walk', async ({
  page,
}) => {
  await mount(page, '<section data-before><h2>Title</h2></section>')
  expect(await balancedHeadings(page)).toEqual([])
})

test('a long token that may not break is named, and passes once it breaks', async ({
  page,
}) => {
  const token = (style: string) =>
    `<div style="width:120px"><span id="t" style="display:block;${style}">${'x'.repeat(40)}</span></div>`
  await mount(page, token('overflow-wrap:normal'))
  expect(await unbreakableText(page)).toEqual([
    expect.stringMatching(/^span#t /),
  ])
  await mount(page, token('overflow-wrap:anywhere'))
  expect(await unbreakableText(page)).toEqual([])
  await mount(page, token('overflow-wrap:normal;word-break:break-all'))
  expect(await unbreakableText(page)).toEqual([])
})

test('a long token on a line that keeps its own end is left alone', async ({
  page,
}) => {
  const token = 'x'.repeat(40)
  await mount(
    page,
    `<span style="white-space:nowrap">${token}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:normal">${token}</span>`,
  )
  expect(await unbreakableText(page)).toEqual([])
})

test('a long token in a before half is left out of the token walk', async ({
  page,
}) => {
  await mount(page, `<section data-before><p>${'x'.repeat(40)}</p></section>`)
  expect(await unbreakableText(page)).toEqual([])
})

test(
  'a wrapped paragraph is named, and passes once it is pretty',
  { tag: '@chromium-only' },
  async ({ page }) => {
    const para = (style: string) =>
      `<div style="width:120px"><p id="p" style="${style}">A paragraph long enough to wrap onto several lines</p></div>`
    await mount(page, para('text-wrap:wrap'))
    expect(await prettyProse(page)).toEqual(['p#p < '])
    await mount(page, para('text-wrap:pretty'))
    expect(await prettyProse(page)).toEqual([])
  },
)

test('a one-line paragraph is left alone', async ({ page }) => {
  await mount(page, '<p style="text-wrap:wrap">Short</p>')
  expect(await prettyProse(page)).toEqual([])
})

const wrapped = 'A paragraph long enough to wrap onto several lines'

for (const [exception, wrap] of [
  ['pre', (p: string) => `<pre style="white-space:pre-wrap">${p}</pre>`],
  [
    'a table',
    (p: string) =>
      `<table style="width:120px;table-layout:fixed"><tbody><tr><td>${p}</td></tr></tbody></table>`,
  ],
  ['a PDF text layer', (p: string) => `<div class="mc-pdf-text">${p}</div>`],
  ['an editable', (p: string) => `<div contenteditable>${p}</div>`],
] as const) {
  test(`prose in ${exception} is left alone, and named outside it`, async ({
    page,
  }) => {
    const p = `<p>${wrapped}</p>`
    await mount(page, `<div style="width:120px"><div>${p}</div></div>`)
    expect(await prettyProse(page)).toHaveLength(1)
    await mount(page, `<div style="width:120px">${wrap(p)}</div>`)
    expect(await prettyProse(page)).toEqual([])
  })
}

test('prose in a before half is left out of the prose walk', async ({
  page,
}) => {
  const p = `<p>${wrapped}</p>`
  await mount(page, `<section style="width:120px">${p}</section>`)
  expect(await prettyProse(page)).toHaveLength(1)
  await mount(page, `<section data-before style="width:120px">${p}</section>`)
  expect(await prettyProse(page)).toEqual([])
})

test("the sampler's rules leave a portalled library panel to the library", async ({
  page,
}) => {
  await page.addStyleTag({
    path: fileURLToPath(new URL('../sampler/src/sampler.css', import.meta.url)),
  })
  await mount(page, '<main><button id="own">Own</button></main>')
  await page.evaluate(() => {
    const panel = document.createElement('div')
    panel.className = 'mc-popover'
    panel.innerHTML = '<button id="panel">Panel</button>'
    document.body.append(panel)
  })
  expect((await focusRings(page)).unringed).toEqual([
    expect.stringMatching(/^button#panel\b.*\(0 rings\)$/),
  ])
  expect(await selectableControls(page)).toEqual(['button#panel < mc-popover'])
})
