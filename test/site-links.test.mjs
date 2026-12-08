import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  FOOTER_COLUMNS,
  HEADER_LINKS,
  LEGAL_PATH,
  SECTION_LINKS,
} from '@metacensus/library-ui/site-links'

test('the Footer links the legal section once and the organization on GitHub', () => {
  const hrefs = FOOTER_COLUMNS.flatMap((column) =>
    column.links.map((link) => link.href),
  )
  assert.equal(hrefs.filter((href) => href === LEGAL_PATH).length, 1)
  assert.ok(hrefs.includes('https://github.com/metacensus'))
})

test('the Footer lists no link the Header or the section bar shows', () => {
  const shown = new Set(
    [...HEADER_LINKS, ...SECTION_LINKS].map((link) => link.href),
  )
  for (const column of FOOTER_COLUMNS)
    for (const link of column.links) assert.ok(!shown.has(link.href), link.href)
})
