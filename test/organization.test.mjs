import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  humansTxt,
  organizationJsonLd,
  organizationJsonLdScript,
} from '@metacensus/library-ui/organization'

const expected = (name) =>
  readFileSync(join(import.meta.dirname, 'expected', name), 'utf8')

test('the Organization JSON-LD matches the committed file', () => {
  assert.equal(
    JSON.stringify(organizationJsonLd(), null, 2) + '\n',
    expected('organization.jsonld'),
  )
})

test('humans.txt matches the committed file', () => {
  assert.equal(humansTxt(), expected('humans.txt'))
})

test('the script body has no `<` and parses back to the JSON-LD', () => {
  const script = organizationJsonLdScript()
  assert.ok(!script.includes('<'))
  assert.deepEqual(JSON.parse(script), organizationJsonLd())
})

test('the logo URL every release names resolves to the shipped mark', () => {
  // Every release's Organization logo is marks/mark.svg on main, so that copy
  // stays for good, whatever the layout of the packages.
  const root = join(import.meta.dirname, '..')
  assert.equal(
    readFileSync(join(root, 'marks/mark.svg'), 'utf8'),
    readFileSync(join(root, 'packages/library-ui/marks/mark.svg'), 'utf8'),
  )
})
