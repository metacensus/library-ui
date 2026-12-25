import { expect, test } from '@playwright/test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Meter } from '@metacensus/library-ui'
import { inkedShare } from './rules/share.js'

test('under style-src self, a server-rendered share draws at its width', async ({
  page,
}) => {
  await page.route('/meter', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: {
        'content-security-policy':
          "default-src 'self'; style-src 'self'; img-src data:",
      },
      body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Meter</title><link rel="stylesheet" href="/harness.css"></head><body>${renderToStaticMarkup(
        h(Meter, { label: 'For', value: 0.4 }),
      )}</body></html>`,
    }),
  )
  await page.goto('/meter')
  expect(await page.locator('[style]').count()).toBe(0)
  const fill = page.locator('progress.mc-meter-fill')
  await expect(fill).toHaveAttribute('value', '0.4')
  expect(await inkedShare(fill, 'var(--mc-meter-ink)')).toBeCloseTo(0.4, 1)
})
