// Packs each workspace package as npm publishes it, after the build, and reads
// what the tarball would hold.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { test } from 'node:test'

const root = join(import.meta.dirname, '..')
const rootManifest = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
)

const packages = JSON.parse(
  execFileSync('npm', ['pack', '--dry-run', '--json', '--workspaces'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
).map(({ name, files }) => {
  const dir = join(root, 'packages', name.split('/')[1])
  return {
    name,
    dir,
    manifest: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')),
    packed: new Set(files.map(({ path }) => path)),
  }
})

/** Every target of an `exports` value, each condition's included. */
const targets = (value) =>
  typeof value === 'string'
    ? [value.replace(/^\.\//, '')]
    : Object.values(value).flatMap(targets)

/** The packed paths a target names: itself, or each match of its `*`. */
const matches = (target, packed) => {
  if (!target.includes('*')) return packed.has(target) ? [target] : []
  const [before, after] = target.split('*').map(RegExp.escape)
  const pattern = new RegExp(`^${before}.+${after}$`)
  return [...packed].filter((path) => pattern.test(path))
}

/** An `import`, `export … from` or `import()` specifier; not a property or a
 *  string that reads `import`. */
const SPECIFIER =
  /(?<![\w$.'"])(?:import|export)\s*(?:[\w$*{},\s]+?\s*from\s*)?['"]([^'"]+)['"]|(?<![\w$.'"])import\s*\(\s*['"]([^'"]+)['"]\s*\)/g

test('neither package packs a sampler file, sample data or a test fixture', () => {
  const segments = [
    'sampler',
    'test',
    'tests',
    'fixtures',
    'expected',
    'browser',
  ]
  assert.equal(packages.length, rootManifest.workspaces.length)
  for (const { name, packed } of packages) {
    assert.deepEqual(
      [...packed].filter(
        (path) =>
          path.split('/').some((segment) => segments.includes(segment)) ||
          /sample|fixture/i.test(path) ||
          /\.(test|spec)\.[^/]+$/.test(path),
      ),
      [],
      name,
    )
  }
})

test('every export of each package resolves to a packed file', () => {
  for (const { name, manifest, packed } of packages) {
    for (const [entry, value] of Object.entries(manifest.exports)) {
      for (const target of targets(value)) {
        assert.ok(matches(target, packed).length > 0, `${name} ${entry}`)
      }
    }
  }
})

test('everything an export reaches is packed, or a builtin, dependency or peer', () => {
  for (const { name, dir, manifest, packed } of packages) {
    const declared = new Set([
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
    ])
    const queue = Object.values(manifest.exports)
      .flatMap(targets)
      .flatMap((target) => matches(target, packed))
    const seen = new Set()
    while (queue.length > 0) {
      const file = queue.pop()
      if (seen.has(file) || !/\.(js|mjs|astro)$/.test(file)) continue
      seen.add(file)
      const source = readFileSync(join(dir, file), 'utf8')
      for (const [, from, imported] of source.matchAll(SPECIFIER)) {
        const specifier = from ?? imported
        if (specifier.startsWith('.')) {
          const path = posix.join(posix.dirname(file), specifier)
          assert.ok(packed.has(path), `${name} ${file} imports ${specifier}`)
          queue.push(path)
        } else if (!specifier.startsWith('node:')) {
          const [scope, bare] = specifier.split('/')
          const dependency = scope.startsWith('@') ? `${scope}/${bare}` : scope
          assert.ok(
            declared.has(dependency),
            `${name} ${file} imports ${specifier}, which it does not declare`,
          )
        }
      }
    }
  }
})

test('library-ui pins react-aria and react-stately where react-aria-components does, so one copy installs', () => {
  const { manifest } = packages.find(
    ({ name }) => name === '@metacensus/library-ui',
  )
  const components = JSON.parse(
    readFileSync(
      join(root, 'node_modules/react-aria-components/package.json'),
      'utf8',
    ),
  )
  for (const name of ['react-aria', 'react-stately'])
    assert.equal(
      manifest.dependencies[name],
      components.dependencies[name],
      name,
    )
})
