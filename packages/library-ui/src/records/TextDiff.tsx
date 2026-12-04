import { Fragment, type HTMLAttributes, type ReactNode } from 'react'
import { cn } from '../foundations/cn.js'
import { diffWords, type Edit } from './diff.js'

/** `before` shows the first version and its removals, `after` the second and
 *  its additions, `inline` both. */
export type DiffShow = 'inline' | 'before' | 'after'
/** Heard at the start of each mark. */
export type DiffWords = { removed: string; added: string }

export const WORDS: DiffWords = { removed: 'removed', added: 'added' }

/** Whether `show` holds what is `kind`. */
const shown = (kind: Edit, show: DiffShow) =>
  kind === 'same' ||
  show === 'inline' ||
  (kind === 'removed') === (show === 'before')

/** A removal struck or an addition underlined, opening with its hidden words. */
export const mark = (
  kind: Exclude<Edit, 'same'>,
  words: DiffWords,
  children: ReactNode,
) => {
  const Tag = kind === 'removed' ? 'del' : 'ins'
  return (
    <Tag className={`mc-diff-${kind}`}>
      <span className="mc-diff-said">{words[kind]}: </span>
      {children}
    </Tag>
  )
}

type TextDiffProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  before: string
  after: string
  show?: DiffShow
  words?: DiffWords
}

/** Two versions of a text, word by word: what only the first holds struck
 *  through, what only the second holds underlined, a change in spacing alone
 *  unmarked. */
export function TextDiff({
  before,
  after,
  show = 'inline',
  words = WORDS,
  className,
  ...props
}: TextDiffProps) {
  return (
    <span className={cn('mc-text-diff', className)} {...props}>
      {diffWords(before, after)
        .filter(({ kind }) => shown(kind, show))
        .map(({ kind, text }, i) => {
          const [, lead, core, trail] = /^(\s*)(.*?)(\s*)$/su.exec(text)!
          return kind === 'same' || !core ? (
            text
          ) : (
            <Fragment key={i}>
              {lead}
              {mark(kind, words, core)}
              {trail}
            </Fragment>
          )
        })}
    </span>
  )
}
