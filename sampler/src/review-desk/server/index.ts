import { fileOf } from './files'
import type { Paper } from './model'
import { generate } from './seed'
import { createStore } from './store'

const store = createStore({
  storage: sessionStorage,
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  generate,
})

export const { read, write, switches, setSwitches } = store

/** Answers a paper's PDF and its anchors, or nothing for a paper with none. */
export const paperFile = (paper: Paper) => store.answer(() => fileOf(paper))

/** Every query's key starts with this, so a write refreshes every query. */
export const key = (...parts: (string | number)[]) =>
  ['review-desk', ...parts] as const
