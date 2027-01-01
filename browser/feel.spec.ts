import { expect, test, type Page } from '@playwright/test'
import { uncontainedScrollers } from './rules/feel'

/** Mounts `html` where a spec's markup goes. */
const mount = (page: Page, html: string) =>
  page.evaluate((html) => {
    document.getElementById('root')!.innerHTML = html
  }, html)

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

// Each check names its offender, and passes the same markup once corrected.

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
