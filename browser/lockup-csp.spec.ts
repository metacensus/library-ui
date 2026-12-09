import { expect, test } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SiteFooter } from '@metacensus/library-ui'
import {
  LOCKUP_MARK_BOX,
  LOCKUP_VIEWBOX,
  WORDMARK_VIEWBOX,
} from '../packages/library-ui/src/glyphs/marks/geometry.js'

const [, , lockupWidth = 1, lockupHeight = 1] =
  LOCKUP_VIEWBOX.split(' ').map(Number)
const [wordmarkX = 0, , wordmarkWidth = 1] =
  WORDMARK_VIEWBOX.split(' ').map(Number)

test('under style-src-attr none the footer lockup still places its mark and wordmark', async ({
  page,
}) => {
  const blocked: string[] = []
  page.on('console', (message) => {
    if (message.text().includes('style-src-attr')) blocked.push(message.text())
  })
  // The footer as a server renders it, so a `style` attribute would be in the markup for the policy to block.
  await page.route('/footer', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: { 'Content-Security-Policy': "style-src-attr 'none'" },
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Footer</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(h(SiteFooter))}</body></html>`,
    }),
  )
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/footer')

  const root = page.locator('.mc-evidence-consensus')
  await expect(root).toBeVisible()
  expect(
    await root.evaluate(
      (el) =>
        el.querySelectorAll('[style]').length +
        Number(el.hasAttribute('style')),
    ),
  ).toBe(0)

  const lockup = (await root.boundingBox())!
  const mark = (await root
    .locator('.mc-evidence-consensus-mark')
    .boundingBox())!
  const wordmark = (await root
    .locator('.mc-evidence-consensus-wordmark')
    .boundingBox())!
  const near = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThan(0.5)

  near(lockup.width / lockup.height, lockupWidth / lockupHeight)
  const at = (part: number, whole: number, size: number) =>
    (part / whole) * size
  near(mark.x - lockup.x, at(LOCKUP_MARK_BOX.x, lockupWidth, lockup.width))
  near(mark.y - lockup.y, at(LOCKUP_MARK_BOX.y, lockupHeight, lockup.height))
  near(mark.width, at(LOCKUP_MARK_BOX.width, lockupWidth, lockup.width))
  near(mark.height, at(LOCKUP_MARK_BOX.height, lockupHeight, lockup.height))
  near(wordmark.x - lockup.x, at(wordmarkX, lockupWidth, lockup.width))
  near(wordmark.y - lockup.y, 0)
  near(wordmark.width, at(wordmarkWidth, lockupWidth, lockup.width))
  near(wordmark.height, lockup.height)
  expect(blocked).toEqual([])
})
