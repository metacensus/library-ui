// Writes the sampler's sample papers to the directory given, or to
// sampler/public/papers: each paper as `<id>.pdf`, and `evidence.json`, what
// `locate` and `ocr` make of them. Needs the built package.
import { join } from 'node:path'
import { argv } from 'node:process'
import { evidence } from './evidence.mjs'
import { generate } from './papers.mjs'

const dir = argv[2] ?? join(import.meta.dirname, '../../sampler/public/papers')
await generate(dir)
await evidence(dir)
