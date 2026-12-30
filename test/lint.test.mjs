import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
  'packages/library-ui/src/input/X.tsx',
  'packages/library-ui/src/input/app/X.tsx',
  'sampler/src/review-desk/X.tsx',
  'browser/X.tsx',
]

const jsx = (body) => `export const X = () => (\n  ${body}\n)\n`

const attributes = [
  ['a button', '<button title="Close">x</button>'],
  ['an SVG shape', '<svg><path title="Edge" d="" /></svg>'],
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

const styles = readFileSync(
  join(root, 'packages/library-ui/src/css/styles.css'),
  'utf8',
)

/** The sections of styles.css, each from its opening comment to the next. */
const sections = styles.split(/\n\n(?= {2}\/\* )/).map((text) => ({
  title: /(?:^|@layer mc \{\n) {2}\/\* ([^:.]+)/.exec(text)?.[1],
  text,
}))

/** The sections that stop their motion outright, which the kit's multipliers
 *  cannot: the loops and ValueControl's one ring, and Button's badge panel,
 *  which shows without its fade. */
const ownStop = ['Tabs', 'Button', 'ValueControl', 'Chat pane']

test('no section of styles.css but those that stop outright holds a reduced-motion block: the switches in tokens.css stop the rest', () => {
  assert.deepEqual(
    sections
      .filter(({ text }) => /prefers-reduced-motion|:root\.still/.test(text))
      .map(({ title }) => title),
    ownStop,
  )
})
