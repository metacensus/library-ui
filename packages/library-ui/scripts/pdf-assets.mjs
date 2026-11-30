// Copies what the pinned pdf.js loads at run time into dist/pdf-assets/, or the
// directory named as the argument, which callers serve from their own origin.
import { cpSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join, resolve } from 'node:path'
import { argv } from 'node:process'

const from = dirname(
  createRequire(import.meta.url).resolve('pdfjs-dist/package.json'),
)
const to = resolve(argv[2] ?? join(import.meta.dirname, '../dist/pdf-assets'))

rmSync(to, { recursive: true, force: true })
for (const path of [
  'build/pdf.worker.min.mjs',
  'wasm',
  'cmaps',
  'standard_fonts',
  'iccs',
]) {
  cpSync(join(from, path), join(to, basename(path)), {
    recursive: true,
  })
}
