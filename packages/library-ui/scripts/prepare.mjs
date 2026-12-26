// Builds `dist/` for an install from a git source, which holds no build; a
// package that already has one, such as the one `pnpm pack` builds, keeps it.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
if (!existsSync(join(root, 'dist/index.js'))) {
  execFileSync('pnpm', ['run', 'build'], { cwd: root, stdio: 'inherit' })
}
