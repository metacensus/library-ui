/// <reference types="vite/client" />

/** The deep pass's review sheet: each change a Task of the pass made, the
 *  rules it applies, where it shows, before and after, the public API it
 *  breaks, and what keeping or reverting it takes. Each Task writes its own
 *  file in `./changes/`, exporting `task` and importing types only, so the
 *  Node tests load it as it is; this module gathers them. */

import type { Finding, Rule } from '../ux-overhaul/findings'
import { TASK_ORDER } from './epic'

type Change = {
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
  /** Screenshots cropped to what changed, each a file name in `./shots/`:
   *  WebP of at most 150 KB, which the sheet imports as assets, since
   *  `sampler/public` is not committed. */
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

/** Every change, most reach first, then in the Epic's order. */
export const CHANGES: Entry[] = TASKS.flatMap(({ changes, ...task }) =>
  changes.map((change) => ({ ...change, task })),
).sort(
  (a, b) =>
    b.reach - a.reach ||
    TASK_ORDER.indexOf(a.task.issue) - TASK_ORDER.indexOf(b.task.issue),
)

/** A screenshot, as Astro imports an image: its URL and its size. */
type Shot = { src: string; width: number; height: number }

const SHOTS = import.meta.glob<Shot>('./shots/*.webp', {
  eager: true,
  import: 'default',
})

/** The screenshot a change names. */
export const shotOf = (name: string) => SHOTS[`./shots/${name}`]

export const issueHref = (issue: number) =>
  `https://github.com/metacensus/library-ui/issues/${issue}`

/** What a reviewer may meet that the pass's changes do not fix. */
export const KNOWN_ISSUES: string[] = [
  'Firefox has no `overlay` transition, so a dialog’s exit fade is cut short when it leaves the top layer; it opens with its fade as elsewhere.',
  'Where a browser lacks `document.startViewTransition`, a theme a pointer picks changes at once, as it does after a key.',
  'Firefox 159 crashes a tab when Playwright and the page both read `ariaLabelledByElements` (Mozilla bug 2090055). Specs that name an element through `aria-labelledby` and then read its animations or style call `labelledByGuard` from `browser/rules/labelled-by.ts`, to be removed once Playwright ships Firefox r1575.',
  'The package README’s Upgrading section heads its breaks `Next minor`, to be named for the version once one is chosen.',
  'The reviews’ nits, each small and independent, wait in #919, among them StickyBar’s sentinel and PageHeader’s condensed copy covering SectionShell’s sticky links.',
  'DisplayChoices clips “System (light)” in its Theme segment in a rail under about 18rem, since its segments are equal columns; `/display-choices/` sets its rail to the panel’s 19rem.',
  'Four sections of `styles.css` keep a reduced-motion block of their own, as `test/lint.test.mjs` lists: Tabs’ progress and the chat pane’s dots loop and ValueControl’s ring pulses, so each stops outright, which the kit’s multipliers cannot do; Button’s badge panel shows without its fade, as its Task chose.',
]
