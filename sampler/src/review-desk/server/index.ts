import { fileOf } from './files'
import type { Db, Paper } from './model'
import { generate } from './seed'

// The fake server: the records in sessionStorage, each answer after a delay,
// or a failure while the switch counts down.

const RECORDS = 'review-desk:records'
const SWITCHES = 'review-desk:server'

/** How the server answers, kept under `review-desk:server`: after `latency`
 *  ms, failing the next `failures` requests. */
export type Switches = { latency: number; failures: number }

export const switches = (): Switches => ({
  latency: 300,
  failures: 0,
  ...JSON.parse(sessionStorage.getItem(SWITCHES) ?? '{}'),
})

export const setSwitches = (to: Switches) =>
  sessionStorage.setItem(SWITCHES, JSON.stringify(to))

const save = (db: Db) => {
  sessionStorage.setItem(RECORDS, JSON.stringify(db))
  return db
}

const load = (): Db => {
  const saved = sessionStorage.getItem(RECORDS)
  return saved ? JSON.parse(saved) : save(generate())
}

async function answer<T>(work: () => T | Promise<T>): Promise<T> {
  const { latency, failures } = switches()
  if (failures > 0) setSwitches({ latency, failures: failures - 1 })
  await new Promise((done) => setTimeout(done, latency))
  if (failures > 0) throw new Error('The server did not answer.')
  return work()
}

/** Answers what `select` reads of the records. */
export const read = <T>(select: (db: Db) => T) => answer(() => select(load()))

/** Saves and answers what `change`, usually a rule, makes of the records. */
export const write = (change: (db: Db) => Db) =>
  answer(() => save(change(load())))

/** Answers a paper's PDF and its anchors, or nothing for a paper with none. */
export const paperFile = (paper: Paper) => answer(() => fileOf(paper))
