import {
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { CheckIcon } from '../../glyphs/icons/CheckIcon.js'
import { Odometer } from '../../motion/Odometer.js'
import { Swap } from '../../motion/Swap.js'
import { Button } from '../../input/Button.js'
import { Meter } from '../../status/Meter.js'
import { StatusLine } from '../../status/StatusLine.js'
import { cn } from '../../ground/cn.js'
import { Card } from '../../containers/Card.js'
import { DescriptionList } from '../../records/DescriptionList.js'
import { diffWords, isWord, tokens } from '../diff.js'
import { ListDiff } from '../ListDiff.js'
import { TextDiff, type DiffWords } from '../TextDiff.js'

type ListItem = ComponentProps<typeof ListDiff>['before'][number]
type Side = 'a' | 'b'

export type CompareVersion = {
  /** Heads its column, and labels it when stacked. */
  name: string
  /** The option that keeps it. */
  pick: string
  /** Heard before a mark only it holds; `only in ${name}` by default. */
  only?: string
}

/** A value is shown whole in each version, a text marked word by word and a
 *  list by its items' keys. */
export type CompareField = { id: string; label: string } & (
  | {
      kind: 'value'
      values: readonly [string, string]
      render?: (value: string) => ReactNode
    }
  | { kind: 'text'; values: readonly [string, string] }
  | {
      kind: 'list'
      values: readonly [readonly ListItem[], readonly ListItem[]]
    }
)

/** The version kept, by field id; a field absent is unresolved. */
export type CompareResolution = Readonly<Record<string, Side>>

type CompareProps = {
  versions: readonly [CompareVersion, CompareVersion]
  fields: readonly CompareField[]
  value: CompareResolution
  onChange: (value: CompareResolution) => void
  /** Each field's label, and the fold's title, at this heading level. */
  level: 2 | 3 | 4 | 5 | 6
  /** Two buttons' words: keep every differing field's first version, or its second. */
  keepAll?: readonly [string, string]
  className?: string
}

const keyOf = (item: ListItem) => (typeof item === 'string' ? item : item.key)
const words = (text: string) => tokens(text).filter(isWord).length

/** How a field shows: not at all among the differences, as one inline line
 *  of a text whose versions keep two thirds of their words, or in two
 *  columns. A value differs at all, a text by more than spacing, a list by
 *  which keys it holds. */
function layout(field: CompareField): 'same' | 'inline' | 'columns' {
  if (field.kind === 'value')
    return field.values[0] === field.values[1] ? 'same' : 'columns'
  if (field.kind === 'list') {
    const [a, b] = field.values.map((items) => new Set(items.map(keyOf)))
    return a!.size === b!.size && [...a!].every((key) => b!.has(key))
      ? 'same'
      : 'columns'
  }
  const [a, b] = field.values
  const parts = diffWords(a, b)
  if (!parts.some((part) => part.kind !== 'same' && /\S/.test(part.text)))
    return 'same'
  const kept = parts
    .filter((part) => part.kind === 'same')
    .reduce((n, part) => n + words(part.text), 0)
  return 3 * kept >= 2 * Math.max(words(a), words(b)) ? 'inline' : 'columns'
}

/** The ids of the fields whose versions differ: with none, there is nothing to
 *  compare. */
export const differingFields = (fields: readonly CompareField[]) =>
  fields.filter((field) => layout(field) !== 'same').map(({ id }) => id)

/** One version of `field`: the first with its removals, or the second with its
 *  additions. */
function version(field: CompareField, pick: Side, said: DiffWords) {
  if (field.kind === 'value') {
    const value = field.values[pick === 'a' ? 0 : 1]
    return field.render ? field.render(value) : value
  }
  const shown = {
    show: pick === 'a' ? 'before' : 'after',
    words: said,
  } as const
  return field.kind === 'text' ? (
    <TextDiff before={field.values[0]} after={field.values[1]} {...shown} />
  ) : (
    <ListDiff before={field.values[0]} after={field.values[1]} {...shown} />
  )
}

const counted = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`

/** Two versions of one record, field by field: each field that differs is a
 *  radio group of its versions, or one inline line for a text changed a
 *  little with a pill per version, and pressing a version keeps it; the
 *  fields that match fold into one Card. A row stuck to the top counts what
 *  is resolved and goes to the next that is not. Below 40rem of its own width
 *  each field stacks, each version under its name. Controlled. */
export function Compare({
  versions,
  fields,
  value,
  onChange,
  level,
  keepAll,
  className,
}: CompareProps) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const Heading = `h${level}` as const
  const [a, b] = versions
  const said = {
    removed: a.only ?? `only in ${a.name}`,
    added: b.only ?? `only in ${b.name}`,
  }
  const layouts = useMemo(
    () => new Map(fields.map((f) => [f, layout(f)])),
    [fields],
  )
  const differing = fields.filter((field) => layouts.get(field) !== 'same')
  const matching = fields.filter((field) => layouts.get(field) === 'same')
  const resolved = differing.filter((field) => value[field.id]).length
  const done = resolved === differing.length
  // The closing check blurs in only when the last difference is resolved
  // here, not on a first render already done.
  const [wasDone, setWasDone] = useState(done)
  const [reached, setReached] = useState(false)
  if (wasDone !== done) {
    setWasDone(done)
    setReached(done)
  }
  const keep = (pick: Side) =>
    onChange(Object.fromEntries(differing.map((field) => [field.id, pick])))
  const total = counted(differing.length, 'difference', 'differences')

  // The field last focused, which Next unresolved moves on from.
  const last = useRef(-1)
  /** Scrolls to the first unresolved field after the one last focused, and
   *  focuses its first version. */
  const next = () => {
    const groups = [
      ...(root.current?.querySelectorAll<HTMLElement>('.mc-compare-field') ??
        []),
    ]
    const from = last.current
    const target = [
      ...groups.slice(from + 1),
      ...groups.slice(0, from + 1),
    ].find((group) => !group.hasAttribute('data-kept'))
    if (!target) return
    target.scrollIntoView({ block: 'center' })
    target
      .querySelector<HTMLInputElement>('input')
      ?.focus({ preventScroll: true })
  }

  const radio = (field: CompareField, pick: Side, n: number) => (
    <input
      type="radio"
      name={`${id}-${field.id}`}
      value={pick}
      checked={value[field.id] === pick}
      onChange={() => onChange({ ...value, [field.id]: pick })}
      aria-label={versions[n]!.pick}
      className="mc-compare-radio"
    />
  )

  return (
    <div ref={root} className={cn('mc-compare', className)}>
      {differing.some((field) => field.kind !== 'value') && (
        <p className="mc-compare-legend">
          <span className="mc-diff-removed">Struck through</span>:{' '}
          {said.removed}. <span className="mc-diff-added">Underlined</span>:{' '}
          {said.added}.
        </p>
      )}
      {differing.length > 0 && (
        <div className="mc-compare-progress">
          <Meter
            aria-label="Differences resolved"
            value={resolved}
            max={differing.length}
            valueText={`${resolved} of ${differing.length}`}
            tone={done ? 'positive' : 'progress'}
          />
          <p className="mc-compare-count">
            <Odometer value={resolved} /> of {total} resolved
          </p>
          {!done && (
            <Button variant="text" size="compact" onClick={next}>
              Next unresolved
            </Button>
          )}
          {keepAll && differing.length > 1 && (
            <span className="mc-compare-all">
              <Button
                variant="secondary"
                size="compact"
                onClick={() => keep('a')}
              >
                {keepAll[0]}
              </Button>
              <Button
                variant="secondary"
                size="compact"
                onClick={() => keep('b')}
              >
                {keepAll[1]}
              </Button>
            </span>
          )}
        </div>
      )}
      {differing.length > 0 && (
        <div className="mc-compare-fields">
          {differing.some((field) => layouts.get(field) === 'columns') && (
            <div className="mc-compare-head" aria-hidden="true">
              <span>{a.name}</span>
              <span>{b.name}</span>
            </div>
          )}
          {differing.map((field, i) => {
            const kept = value[field.id]
            return (
              <div
                key={field.id}
                role="radiogroup"
                aria-labelledby={`${id}-${i}`}
                className="mc-compare-field"
                data-kept={kept}
                onFocus={() => (last.current = i)}
              >
                <Heading id={`${id}-${i}`} className="mc-compare-label">
                  {field.label}
                  {kept && <CheckIcon className="mc-compare-resolved" />}
                </Heading>
                <span className="mc-compare-said">
                  {kept ? 'Resolved' : 'Differs'}
                </span>
                {field.kind === 'text' && layouts.get(field) === 'inline' ? (
                  <div className="mc-compare-inline">
                    <p>
                      <TextDiff
                        before={field.values[0]}
                        after={field.values[1]}
                        words={said}
                      />
                    </p>
                    <div className="mc-pills">
                      {(['a', 'b'] as const).map((pick, n) => (
                        <label key={pick} className="mc-pill">
                          {radio(field, pick, n)}
                          <CheckIcon className="mc-pill-check" />
                          <span>{versions[n]!.pick}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ) : (
                  (['a', 'b'] as const).map((pick, n) => (
                    <label
                      key={pick}
                      className="mc-compare-version"
                      data-compare-kept={kept === pick ? '' : undefined}
                    >
                      {radio(field, pick, n)}
                      <span className="mc-compare-name">
                        {versions[n]!.name}
                      </span>
                      {version(field, pick, said)}
                      <Swap
                        value={kept === pick ? 'kept' : 'not'}
                        effect="blur"
                        className="mc-compare-check"
                      >
                        {kept === pick ? <CheckIcon /> : null}
                      </Swap>
                    </label>
                  ))
                )}
              </div>
            )
          })}
        </div>
      )}
      {matching.length > 0 && (
        <Card
          collapsible
          level={level}
          title={counted(matching.length, 'field matches', 'fields match')}
          foldedSummary={matching.map((field) => field.label).join(', ')}
        >
          <DescriptionList
            layout="rows"
            items={matching.map((field) => ({
              label: field.label,
              value: version(field, 'a', said),
            }))}
          />
        </Card>
      )}
      <StatusLine
        state={done ? 'done' : 'idle'}
        data-reached={reached ? '' : undefined}
      >
        {differing.length === 0
          ? 'Nothing differs'
          : resolved < differing.length
            ? `${resolved} of ${total} resolved`
            : `All ${total} resolved`}
      </StatusLine>
    </div>
  )
}
