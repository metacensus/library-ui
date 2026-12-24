/// <reference types="vite/client" />

/** The deep pass's review sheet: each change a Task of the pass made, the
 *  rules it applies, where it shows, before and after, the public API it
 *  breaks, and what keeping or reverting it takes. Each Task writes its own
 *  file in `./changes/`, exporting `task`; this module gathers them. */

import type { Finding, Rule } from '../ux-overhaul/findings'

export type { Rule }

export type Change = {
  /** A slug, unique across every Task's file; the entry's anchor. */
  id: string
  /** The end state, in a sentence. */
  title: string
  rules: [Rule, ...Rule[]]
  /** The sampler paths that show it, a hash naming an example. */
  where: string[]
  /** What was there, with its values. */
  before: string
  /** What is there now, with its values. */
  after: string
  /** The first pass's findings this change goes past. */
  firstPass?: Finding['id'][]
  /** Each public API break: a removed or renamed export, prop, class, token
   *  or default. Empty when there is none. */
  breaks: string[]
  /** Keep or revert: why it stays, and what a revert takes. */
  keep: string
  /** How much a consuming app sees of it, 5 being every screen. */
  reach: 1 | 2 | 3 | 4 | 5
  /** Screenshots, as paths under `sampler/public/ux-deep/`. */
  shots?: { before: string; after: string }
}

export type Task = { issue: number; name: string; changes: Change[] }

/** A change with the Task that made it. */
export type Entry = Change & { task: Omit<Task, 'changes'> }

/** Every Task with a file in `./changes/`, by issue. */
export const TASKS: Task[] = Object.values(
  import.meta.glob<{ task: Task }>('./changes/*.ts', { eager: true }),
)
  .map(({ task }) => task)
  .sort((a, b) => a.issue - b.issue)

/** Every change, most reach first, then by Task. */
export const CHANGES: Entry[] = TASKS.flatMap(({ changes, ...task }) =>
  changes.map((change) => ({ ...change, task })),
).sort((a, b) => b.reach - a.reach || a.task.issue - b.task.issue)

export const issueHref = (issue: number) =>
  `https://github.com/metacensus/library-ui/issues/${issue}`
