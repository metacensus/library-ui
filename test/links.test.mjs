import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deniedLinks } from '@metacensus/library-ui-astro/links'

const denied = [
  'https://github.com/metacensus/not-listed',
  'https://github.com/MetaCensus/Not-Listed.git',
  'https://www.github.com/metacensus/not-listed/issues/1',
  '//github.com/metacensus/not-listed',
  'https://raw.githubusercontent.com/metacensus/not-listed/main/README.md',
  'https://api.github.com/repos/metacensus/not-listed/contents',
  'https://codeload.github.com/metacensus/not-listed/zip/refs/heads/main',
  'https://ghcr.io/metacensus/not-listed',
  'https://github.com./metacensus/not-listed',
  '//github.com./metacensus/not-listed',
  'https://api.github.com./repos/metacensus/not-listed',
  'https://not-listed.metacensus.org/',
  'https://a.not-listed.metacensus.org/x',
  '//not-listed.metacensus.org/x',
  'https://Not-Listed.MetaCensus.org./',
  'http://localhost:4321/',
  'http://127.0.0.1/',
  'http://[::1]:8080/',
]

const allowed = [
  '/log-in',
  '#problem',
  'partner/',
  'https://metacensus.org/',
  'https://www.metacensus.org/partner/',
  'https://research.metacensus.org/',
  'https://www.metacensus.org./',
  'https://github.com/metacensus',
  'https://github.com/metacensus/',
  'https://github.com/metacensus/library-ui',
  'https://github.com/MetaCensus/Library-UI.git',
  'https://raw.githubusercontent.com/metacensus/library-ui/main/README.md',
  'https://api.github.com/repos/metacensus/library-ui',
  'https://codeload.github.com/metacensus/library-ui/zip/refs/heads/main',
  'https://ghcr.io/metacensus/library-ui',
  'https://github.com./metacensus/library-ui',
  'https://api.github.com/orgs/metacensus',
  'https://github.com/someone/not-listed',
  'https://gist.github.com/someone/abc123',
  'https://example.org/not-listed.metacensus.org',
  'https://notmetacensus.org/',
  'https://example.org./',
  'https://constructor/x',
]

for (const href of denied) {
  test(`denies ${href}`, () => {
    assert.deepEqual(deniedLinks([href]), [href])
  })
}

for (const href of allowed) {
  test(`allows ${href}`, () => {
    assert.deepEqual(deniedLinks([href]), [])
  })
}
