import assert from 'node:assert/strict'
import { join } from 'node:path'
import { test } from 'node:test'
import { ESLint } from 'eslint'

const root = join(import.meta.dirname, '..')
const eslint = new ESLint({ cwd: root })

/** The rules a file at `path` holding `source` breaks. */
const broken = async (path, source) => {
  const [result] = await eslint.lintText(source, {
    filePath: join(root, path),
  })
  return result.messages.map((message) => message.ruleId)
}

/** One file where a title attribute is refused in each of its places. */
const refused = [
  'packages/library-ui/src/controls/X.tsx',
  'packages/library-ui/src/controls/app/X.tsx',
  'sampler/src/app/X.tsx',
  'browser/X.tsx',
]

/** A sketch is a proposal that retires, so it is exempt. */
const exempt = ['sampler/src/sketches/X.tsx']

const jsx = (body) => `export const X = () => (\n  ${body}\n)\n`

const attributes = [
  ['a button', '<button title="Close">x</button>'],
  ['an anchor', '<a href="/" title="Home">x</a>'],
  ['an SVG shape', '<svg><path title="Edge" d="" /></svg>'],
  ['a code element', '<code title="Name">x</code>'],
]

const passes = [
  ['a component title prop', '<Notice title="Heads up">x</Notice>'],
  ['an iframe title', '<iframe title="Paper" src="/" />'],
  ['an SVG title element', '<svg><title>Edge</title></svg>'],
]

test('a title attribute on a lowercase element but iframe fails the lint', async () => {
  for (const path of refused) {
    for (const [name, body] of attributes) {
      assert.deepEqual(
        await broken(path, jsx(body)),
        ['no-restricted-syntax'],
        `${name} in ${path}`,
      )
    }
  }
})

test('a component title prop, an iframe title and an SVG title element pass the lint', async () => {
  for (const path of refused) {
    for (const [name, body] of passes) {
      assert.deepEqual(await broken(path, jsx(body)), [], `${name} in ${path}`)
    }
  }
})

test('a file under sampler/src/sketches may carry a title attribute', async () => {
  for (const path of exempt) {
    for (const [name, body] of attributes) {
      assert.deepEqual(await broken(path, jsx(body)), [], `${name} in ${path}`)
    }
  }
})
