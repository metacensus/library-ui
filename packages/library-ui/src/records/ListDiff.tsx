import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { MinusIcon } from '../foundations/icons/MinusIcon.js'
import { PlusIcon } from '../foundations/icons/PlusIcon.js'
import type { Edit } from './diff.js'
import { mark, WORDS, type DiffShow, type DiffWords } from './TextDiff.js'

type ListItem = string | { key: string; label: ReactNode }

type ListDiffProps = Omit<HTMLAttributes<HTMLUListElement>, 'children'> & {
  before: readonly ListItem[]
  after: readonly ListItem[]
  show?: DiffShow
  words?: DiffWords
}

const keyOf = (item: ListItem) => (typeof item === 'string' ? item : item.key)

/** Each item shown, and whether both lists hold it or one alone. Inline, an
 *  item only `before` holds follows the one it followed there that both hold. */
function rows(
  before: readonly ListItem[],
  after: readonly ListItem[],
  show: DiffShow,
): [Edit, ListItem][] {
  const tag = (kind: Edit, other: readonly ListItem[]) => {
    const held = new Set(other.map(keyOf))
    return (item: ListItem): [Edit, ListItem] => [
      held.has(keyOf(item)) ? 'same' : kind,
      item,
    ]
  }
  const removals = before.map(tag('removed', after))
  if (show === 'before') return removals
  const kept = after.map(tag('added', before))
  if (show === 'after') return kept
  const following = new Map<string | undefined, [Edit, ListItem][]>()
  let anchor: string | undefined
  for (const [kind, item] of removals) {
    if (kind === 'same') anchor = keyOf(item)
    else following.set(anchor, [...(following.get(anchor) ?? []), [kind, item]])
  }
  /** The removals after `key`, once. */
  const take = (key?: string) => {
    const removed = following.get(key) ?? []
    following.delete(key)
    return removed
  }
  return [
    ...take(),
    ...kept.flatMap((row) => [
      row,
      ...(row[0] === 'same' ? take(keyOf(row[1])) : []),
    ]),
  ]
}

/** Two versions of a list compared by membership, not position: an item only
 *  the first holds struck through behind a minus, one only the second holds
 *  underlined behind a plus. */
export function ListDiff({
  before,
  after,
  show = 'inline',
  words = WORDS,
  className,
  ...props
}: ListDiffProps) {
  return (
    <ul role="list" className={cn('mc-list-diff', className)} {...props}>
      {rows(before, after, show).map(([kind, item]) => {
        const label = typeof item === 'string' ? item : item.label
        return kind === 'same' ? (
          <li key={`same ${keyOf(item)}`}>{label}</li>
        ) : (
          <li key={`${kind} ${keyOf(item)}`} className="mc-list-diff-marked">
            {kind === 'removed' ? <MinusIcon /> : <PlusIcon />}
            {mark(kind, words, label)}
          </li>
        )
      })}
    </ul>
  )
}
