// Writes the demo's sample papers to the directory given, or to
// demo/public/papers: each paper as `<id>.pdf`.
import { join } from 'node:path'
import { argv } from 'node:process'
import { generate } from './papers.mjs'

await generate(argv[2] ?? join(import.meta.dirname, '../../demo/public/papers'))
