// Builds and type-checks each consumer against the packed packages, as a
// consumer installs them: outside the repository, from the tarballs and the
// registry, so nothing resolves to the workspace's source or links.
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { env, execPath } from 'node:process'

/** The consumers CI builds against the packed packages, each a directory. */
const CONSUMERS = ['sampler', 'browser/site']

/** What a consumer installs beside the packages, at the lockfile's versions. */
const TOOLCHAIN = [
  'astro',
  '@astrojs/react',
  '@astrojs/check',
  'typescript',
  '@typescript/native',
  'vite',
  '@types/node',
  'react',
  'react-dom',
  '@types/react',
  '@types/react-dom',
  'ajv',
  '@tanstack/react-query',
  '@tanstack/react-router',
  'react-hook-form',
  '@hookform/resolvers',
  'zod',
]

const root = join(import.meta.dirname, '..')
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'))
const output = (command, args) =>
  execFileSync(command, args, { cwd: root, encoding: 'utf8' })
const run = (command, args, cwd) =>
  execFileSync(command, args, {
    cwd,
    stdio: 'inherit',
    env: { ...env, PACKED: '1' },
  })

const tmp = mkdtempSync(join(tmpdir(), 'library-ui-packed-'))
try {
  const tarballs = ['packages/library-ui', 'packages/library-ui-astro'].map(
    (dir) =>
      JSON.parse(
        execFileSync('pnpm', ['pack', '--json', '--pack-destination', tmp], {
          cwd: join(root, dir),
          encoding: 'utf8',
        }),
      ),
  )
  // The installed version of each, an alias as its own alias.
  const installed = (name) => {
    const { name: real, version } = read(`node_modules/${name}/package.json`)
    return real === name ? version : `npm:${real}@${version}`
  }
  writeFileSync(
    join(tmp, 'package.json'),
    JSON.stringify({
      private: true,
      type: 'module',
      dependencies: Object.fromEntries([
        ...tarballs.map(({ name, filename }) => [name, `file:${filename}`]),
        ...TOOLCHAIN.map((name) => [name, installed(name)]),
      ]),
    }),
  )
  // The repository's settings, without its workspace's packages.
  const settings = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8')
  writeFileSync(
    join(tmp, 'pnpm-workspace.yaml'),
    settings.replace(/^packages:\n(?: +- .*\n)+/m, ''),
  )
  run('pnpm', ['install'], tmp)

  // The repository's options, without the paths that point at the source,
  // and with the .tsx imports an Astro site's own options allow.
  const { compilerOptions } = read('tsconfig.json')
  delete compilerOptions.paths
  compilerOptions.allowImportingTsExtensions = true
  const astro = join(tmp, 'node_modules/.bin/astro')
  for (const consumer of CONSUMERS) {
    const files = output('git', ['ls-files', '-z', consumer]).split('\0')
    for (const file of files.filter(Boolean)) {
      mkdirSync(dirname(join(tmp, file)), { recursive: true })
      cpSync(join(root, file), join(tmp, file))
    }
    const dir = join(tmp, consumer)
    writeFileSync(
      join(dir, 'tsconfig.json'),
      JSON.stringify({ compilerOptions, include: ['src'] }),
    )
    run(astro, ['build'], dir)
    if (consumer === 'sampler') {
      // The pages' text, read from the build as a consumer gets it.
      execFileSync(execPath, ['--test', 'scripts/sampler-pages.mjs'], {
        cwd: root,
        stdio: 'inherit',
        env: { ...env, SAMPLER_DIST: join(dir, 'dist') },
      })
    }
    run(astro, ['check'], dir)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
