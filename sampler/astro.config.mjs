import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { env } from 'node:process'

// A page imports the package by name, as a consumer does; each compiled entry
// resolves to its source, so an edit reloads without a build. PACKED=1, set
// by scripts/packed.mjs, resolves the packed package as a consumer's does.
function sourceAlias() {
  const root = join(import.meta.dirname, '../packages/library-ui')
  const { name, exports } = JSON.parse(
    readFileSync(join(root, 'package.json'), 'utf8'),
  )
  return Object.entries(exports)
    .filter(([, target]) => target.default)
    .map(([subpath, { default: built }]) => ({
      find: new RegExp(`^${RegExp.escape(name + subpath.slice(1))}$`),
      replacement: join(
        root,
        built.replace('./dist/', 'src/').replace(/\.js$/, '.ts'),
      ),
    }))
}

export default defineConfig({
  devToolbar: { enabled: false },
  integrations: [react()],
  vite: {
    // The harness serves the sampler on the port it found free, so preview fails rather than move.
    preview: { strictPort: true },
    resolve: { alias: env.PACKED ? [] : sourceAlias() },
    // scripts/browser-measure.mjs maps the coverage it records through these.
    build: { sourcemap: Boolean(env.MEASURE_DIR) },
  },
})
