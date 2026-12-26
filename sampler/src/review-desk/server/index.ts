import { fileOf } from './files'
import type { Paper } from './model'
import { generate } from './seed'
import { createStore } from './store'

export { key } from './cache'
export { citedAnchor } from './files'

const listeners = new Set<() => void>()

const store = createStore({
  // Each write is told to the listeners, so a view of the switches follows
  // the server counting its failures down.
  storage: {
    getItem: (key) => sessionStorage.getItem(key),
    setItem: (key, value) => {
      sessionStorage.setItem(key, value)
      listeners.forEach((listener) => listener())
    },
  },
  wait: (ms) => new Promise((done) => setTimeout(done, ms)),
  generate,
})

export const { read, write, switches, setSwitches } = store

/** Calls `listener` on each change to the stored records or switches, for
 *  `useSyncExternalStore`; returns its unsubscribe. */
export const watch = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Answers a paper's PDF and its anchors, or nothing for a paper with none. */
export const paperFile = (paper: Paper) => store.answer(() => fileOf(paper))
