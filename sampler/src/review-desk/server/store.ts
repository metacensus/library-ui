import type { Db } from './model'

// The fake server: the records in storage, each answer after a delay, or a
// failure while the switch counts down. Its world is handed in, so a test can
// hand it another.

/** Bumped by any change to the model or the seed: a tab holding records under
 *  an older key starts afresh. */
export const RECORDS = 'review-desk:records:v2'
const SWITCHES = 'review-desk:server'

/** How the server answers, kept under `review-desk:server`: after `latency`
 *  ms, failing the next `failures` requests. */
export type Switches = { latency: number; failures: number }

export type World = {
  storage: Pick<Storage, 'getItem' | 'setItem'>
  wait: (ms: number) => Promise<void>
  /** The records a fresh tab starts with. */
  generate: () => Db
}

/** What storage holds under the key, or nothing where it holds no JSON. */
function parsed(storage: World['storage'], key: string) {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

export function createStore({ storage, wait, generate }: World) {
  const switches = (): Switches => ({
    latency: 300,
    failures: 0,
    ...parsed(storage, SWITCHES),
  })
  const setSwitches = (to: Switches) =>
    storage.setItem(SWITCHES, JSON.stringify(to))
  const save = (db: Db) => {
    storage.setItem(RECORDS, JSON.stringify(db))
    return db
  }
  const load = (): Db => parsed(storage, RECORDS) ?? save(generate())

  /** Runs `work` once the latency has passed, unless the switch fails it. */
  async function answer<T>(work: () => T | Promise<T>): Promise<T> {
    const { latency, failures } = switches()
    if (failures > 0) setSwitches({ latency, failures: failures - 1 })
    await wait(latency)
    if (failures > 0) throw new Error('The server did not answer.')
    return work()
  }

  return {
    switches,
    setSwitches,
    answer,
    /** Answers what `select` reads of the records. */
    read: <T>(select: (db: Db) => T) => answer(() => select(load())),
    /** Saves and answers what `change`, usually a rule, makes of the
     *  records; one that throws saves nothing. */
    write: (change: (db: Db) => Db) => answer(() => save(change(load()))),
  }
}
