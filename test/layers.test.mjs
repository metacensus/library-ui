import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { ESLint } from 'eslint'

const eslint = new ESLint({ cwd: join(import.meta.dirname, '..') })

/** The rules a file at `path` holding an app import breaks. */
const broken = async (path) => {
  const [result] = await eslint.lintText(
    "import { Menu } from '../app/Menu.js'\n\nexport const menu = Menu\n",
    { filePath: join(import.meta.dirname, '../packages/library-ui/src', path) },
  )
  return result.messages.map((message) => message.ruleId)
}

test('a static component that imports an app component fails the lint', async () => {
  assert.deepEqual(await broken('static/X.tsx'), ['no-restricted-imports'])
  assert.deepEqual(await broken('app/X.tsx'), [])
})
