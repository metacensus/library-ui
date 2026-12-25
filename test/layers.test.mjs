import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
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

test('every module built on React Aria calls usePressableStyle', () => {
  const missing = readdirSync(src, { recursive: true })
    .filter((path) => /\.tsx?$/.test(path))
    .filter((path) => {
      const source = readFileSync(join(src, path), 'utf8')
      const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
      return (
        /from 'react-aria(-components)?[/']/.test(source) &&
        !(
          /import\s*\{[^}]*\busePressableStyle\b[^}]*\}\s*from\s*'[^']*ground\/app\/pressable\.js'/.test(
            code,
          ) &&
          /\busePressableStyle\(\)/.test(
            code.replace(/^import[\s\S]*?from\s*'[^']*'/gm, ''),
          )
        )
      )
    })
  assert.deepEqual(missing, [])
})

/** A module importing `path` statically, and dynamically. */
const kinds = [
  [
    'a static import',
    (path) => `import { X } from '${path}'\n\nexport const y = X\n`,
    'no-restricted-imports',
  ],
  [
    'a dynamic import',
    (path) => `export const y = () => import('${path}')\n`,
    'no-restricted-syntax',
  ],
]

/** A static and an app file in family `id`, each with the way up to `src/`. */
const files = (id) => [
  [`${id}/X.tsx`, '../'],
  [`${id}/app/X.tsx`, '../../'],
]

for (const [kind, source, rule] of kinds) {
  test(`a static component that imports app code through ${kind} fails the lint`, async () => {
    for (const { id } of FAMILIES) {
      const app = source('./app/Menu.js')
      assert.deepEqual(await broken(`${id}/X.tsx`, app), [rule], id)
      assert.deepEqual(await broken(`${id}/app/X.tsx`, app), [], id)
    }
  })

  test(`a component that imports its package through an entry by ${kind} fails the lint`, async () => {
    for (const { id } of FAMILIES) {
      for (const [file, up] of files(id)) {
        for (const entry of [
          `${up}index.js`,
          '@metacensus/library-ui',
          '@metacensus/library-ui/pdf',
        ]) {
          assert.deepEqual(await broken(file, source(entry)), [rule], file)
        }
      }
    }
  })
}

const pairs = FAMILIES.flatMap((lower, i) =>
  FAMILIES.slice(i + 1).map((higher) => [lower.id, higher.id]),
)

test('a component that imports from a family above its own fails the lint', async () => {
  for (const [lower, higher] of pairs) {
    for (const [kind, source, rule] of kinds) {
      for (const layer of [0, 1]) {
        const [from, up] = files(lower)[layer]
        const [back, down] = files(higher)[layer]
        assert.deepEqual(
          await broken(from, source(`${up}${higher}/X.js`)),
          [rule],
          `${from} into ${higher} by ${kind}`,
        )
        assert.deepEqual(
          await broken(back, source(`${down}${lower}/X.js`)),
          [],
          `${back} into ${lower} by ${kind}`,
        )
      }
    }
  }
})

const paths = FAMILIES.flatMap(({ id }) => files(id).map(([f]) => f))
const nodeFiles = [
  'layer.ts',
  'locate.ts',
  'node.ts',
  'ocr.ts',
  'ocr-worker.cts',
].map((name) => `evidence/pdf/${name}`)

test('a module that imports a Node builtin or fontkit fails the lint, but the Node entries under ./pdf', async () => {
  for (const [kind, source, rule] of kinds) {
    for (const specifier of ['node:fs', '@pdf-lib/fontkit']) {
      for (const file of ['X.ts', ...paths]) {
        assert.deepEqual(
          await broken(file, source(specifier)),
          [rule],
          `${file} by ${kind}`,
        )
      }
      for (const file of nodeFiles)
        assert.deepEqual(await broken(file, source(specifier)), [], file)
    }
  }
})

for (const [peer, specifiers, owner] of [
  ['the OCR engine', ['tesseract.js', '@tesseract.js-data/eng'], 'ocr.ts'],
  ['pdf-lib', ['pdf-lib'], 'layer.ts'],
])
  test(`a module that imports ${peer} fails the lint, but ${owner}`, async () => {
    for (const [kind, source, rule] of kinds) {
      for (const specifier of specifiers) {
        const others = nodeFiles.filter((file) => !file.endsWith(`/${owner}`))
        for (const file of ['X.ts', ...paths, ...others]) {
          assert.deepEqual(
            await broken(file, source(specifier)),
            [rule],
            `${file} by ${kind}`,
          )
        }
        assert.deepEqual(
          await broken(`evidence/pdf/${owner}`, source(specifier)),
          [],
          kind,
        )
      }
    }
  })
