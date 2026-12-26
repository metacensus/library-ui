import assert from 'node:assert/strict'
import { test } from 'node:test'
import { URL } from 'node:url'
import { sitemapXml } from '@metacensus/library-ui-astro/sitemap'

test('the sitemap lists each path at the site, as XML', async () => {
  const response = sitemapXml(new URL('https://example.com'), [
    '/blog/',
    '/blog/posts/a/?x=1&y=2',
  ])
  assert.equal(response.headers.get('Content-Type'), 'application/xml')
  assert.equal(
    await response.text(),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url><loc>https://example.com/blog/</loc></url>',
      '  <url><loc>https://example.com/blog/posts/a/?x=1&amp;y=2</loc></url>',
      '</urlset>',
      '',
    ].join('\n'),
  )
})

test('a sitemap without a site fails', () => {
  assert.throws(() => sitemapXml(undefined, ['/']), /set `site`/)
})
