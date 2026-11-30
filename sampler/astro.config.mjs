import react from '@astrojs/react'
import { defineConfig } from 'astro/config'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '../packages/library-ui')
const { name, exports } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
)

// A page imports the package by name, as a consumer does; each compiled entry
// resolves to its source, so an edit reloads without a build.
const alias = Object.entries(exports)
  .filter(([, target]) => target.default)
  .map(([subpath, { default: built }]) => ({
    find: new RegExp(`^${RegExp.escape(name + subpath.slice(1))}$`),
    replacement: join(
      root,
      built.replace('./dist/', 'src/').replace(/\.js$/, '.ts'),
    ),
  }))

export default defineConfig({
  devToolbar: { enabled: false },
  integrations: [react()],
  vite: { resolve: { alias } },
})
