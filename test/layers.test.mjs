import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { ESLint } from 'eslint'

const eslint = new ESLint({ cwd: join(import.meta.dirname, '..') })

/** The rules a file at `path` holding `source` breaks. */
const broken = async (path, source) => {
  const [result] = await eslint.lintText(source, {
    filePath: join(import.meta.dirname, '../packages/library-ui/src', path),
  })
  return result.messages.map((message) => message.ruleId)
}

const imports = {
  'an app path': [
    "import { Menu } from '../app/Menu.js'\n\nexport const menu = Menu\n",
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
    "export const menu = () => import('../app/Menu.js')\n",
    'no-restricted-syntax',
  ],
}

for (const [through, [source, rule]] of Object.entries(imports)) {
  test(`a static component that imports app code through ${through} fails the lint`, async () => {
    assert.deepEqual(await broken('static/X.tsx', source), [rule])
    assert.deepEqual(await broken('app/X.tsx', source), [])
  })
}
