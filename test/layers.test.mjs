import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ESLint } from 'eslint'
import { FAMILIES } from '@metacensus/library-ui/families'

const src = join(import.meta.dirname, '../packages/library-ui/src')
const eslint = new ESLint({ cwd: join(import.meta.dirname, '..') })

/** The rules a file at `path` holding `source` breaks. */
const broken = async (path, source) => {
  const [result] = await eslint.lintText(source, {
    filePath: join(src, path),
  })
  return result.messages.map((message) => message.ruleId)
}

test('every module sits in a family directory', () => {
  const ids = FAMILIES.map((family) => family.id)
  const outside = readdirSync(src, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(src.length + 1))
    .filter((path) => !['index.ts', 'families.ts'].includes(path))
    .filter((path) => !['css', ...ids].includes(path.split('/')[0]))
  assert.deepEqual(outside, [])
})

const imports = {
  'an app path': [
    "import { Menu } from './app/Menu.js'\n\nexport const menu = Menu\n",
    'no-restricted-imports',
  ],
  'the main entry': [
    "import { Menu } from '../index.js'\n\nexport const menu = Menu\n",
    'no-restricted-imports',
  ],
  'the package itself': [
    "import { Menu } from '@metacensus/library-ui'\n\nexport const menu = Menu\n",
    'no-restricted-imports',
  ],
  'a dynamic import': [
    "export const menu = () => import('./app/Menu.js')\n",
    'no-restricted-syntax',
  ],
}

for (const [through, [source, rule]] of Object.entries(imports)) {
  test(`a static component that imports app code through ${through} fails the lint`, async () => {
    for (const { id } of FAMILIES) {
      assert.deepEqual(await broken(`${id}/X.tsx`, source), [rule], id)
      assert.deepEqual(await broken(`${id}/app/X.tsx`, source), [], id)
    }
  })
}

const pairs = FAMILIES.flatMap((lower, i) =>
  FAMILIES.slice(i + 1).map((higher) => [lower.id, higher.id]),
)

/** A file importing from family `to`, statically and dynamically. */
const upward = [
  [
    'Y.tsx',
    (to) => `import { X } from '../${to}/X.js'\n\nexport const y = X\n`,
    'no-restricted-imports',
  ],
  [
    'app/Y.tsx',
    (to) => `export const y = () => import('../../${to}/app/X.js')\n`,
    'no-restricted-syntax',
  ],
]

test('a component that imports from a family above its own fails the lint', async () => {
  assert.equal(pairs.length, 28)
  for (const [lower, higher] of pairs) {
    for (const [file, source, rule] of upward) {
      assert.deepEqual(
        await broken(`${lower}/${file}`, source(higher)),
        [rule],
        `${lower}/${file} into ${higher}`,
      )
      assert.deepEqual(
        await broken(`${higher}/${file}`, source(lower)),
        [],
        `${higher}/${file} into ${lower}`,
      )
    }
  }
})
