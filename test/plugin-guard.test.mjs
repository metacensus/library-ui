// The build guard, run in real Vite builds of fixture sources.
import assert from 'node:assert/strict'
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { build } from 'vite'
import { pluginGuard } from '@metacensus/library-ui/plugin/vite'

/** Builds `files` from `entry` under a guard, resolving to the bundle's code. */
async function run(files, entry, guard) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'mc-guard-')))
  try {
    for (const [path, source] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), source)
    }
    const result = await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [pluginGuard(guard(root))],
      build: {
        write: false,
        lib: { entry: join(root, entry), formats: ['es'] },
        rollupOptions: { external: [/^@host\//] },
      },
    })
    return [result].flat()[0].output[0].code
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

const side = (root) => ({
  from: join(root, 'plugin'),
  forbid: [join(root, 'host'), '@host/kit'],
})

test('a plugin that imports only its own code builds', async () => {
  const code = await run(
    {
      'plugin/index.js':
        "import { name } from './name.js'\nexport const x = name",
      'plugin/name.js': "export const name = 'plugin'",
    },
    'plugin/index.js',
    side,
  )
  assert.match(code, /plugin/)
})

test('a plugin that imports host code by path fails the build', async () => {
  await assert.rejects(
    run(
      {
        'plugin/index.js': "export { secret } from '../host/secret.js'",
        'host/secret.js': "export const secret = 'host'",
      },
      'plugin/index.js',
      side,
    ),
    /index\.js imports .*host\/secret\.js, which lies across the boundary/,
  )
})

test('a plugin that imports a host package, or its subpath, fails the build', async () => {
  for (const source of ['@host/kit', '@host/kit/button']) {
    await assert.rejects(
      run(
        { 'plugin/index.js': `export * from '${source}'` },
        'plugin/index.js',
        side,
      ),
      /which lies across the boundary/,
      source,
    )
  }
})

test('a package that merely starts with a forbidden name builds', async () => {
  await run(
    { 'plugin/index.js': "export * from '@host/kit-extra'" },
    'plugin/index.js',
    side,
  )
})

test('the guard binds only the modules under `from`', async () => {
  const code = await run(
    {
      'host/index.js': "export { v } from '../plugin/internal.js'",
      'plugin/internal.js': 'export const v = 1',
    },
    'host/index.js',
    (root) => ({ from: join(root, 'plugin'), forbid: [join(root, 'host')] }),
  )
  assert.match(code, /1/)
})

test('a host that imports plugin internals fails the build', async () => {
  await assert.rejects(
    run(
      {
        'host/index.js': "export { v } from '../plugin/internal.js'",
        'plugin/internal.js': 'export const v = 1',
      },
      'host/index.js',
      (root) => ({ from: join(root, 'host'), forbid: [join(root, 'plugin')] }),
    ),
    /which lies across the boundary/,
  )
})
