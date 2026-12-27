import { fieldDisplayNames } from '../../ground/fieldName.js'
import { RUN_WORDS } from './words.js'

/** A vocabulary as runTerms reads it; the contract's Vocabulary assigns to it. */
export type RunVocabulary = {
  name: string
  entries: readonly { id: string; label: string }[]
  retired: readonly { oldId: string; reason: string; replacedBy: string }[]
}

/** A value as runTerms reads it; the contract's Value assigns to it. */
export type RunValue = {
  kind:
    'Unspecified' | 'Text' | 'Number' | 'Flag' | 'Term' | 'Quantity' | 'Missing'
  text: string
  number: string
  flag: boolean
  term?: { vocabulary: string; id: string; printed: string }
  quantity?: {
    asPrinted: string
    scale: string
    value: string
    lower?: { asPrinted: string; value: string }
    upper?: { asPrinted: string; value: string }
  }
  missing: string
}

/** A frame's field as mode reads it; the contract's RunFrame.Field assigns to it. */
export type RunField = { name: string; mode: string; computed?: object }

export type RunWordFamily =
  'mode' | 'reviewKind' | 'retiredReason' | 'certainty'

/** A term with no member's words: an entry id the vocabularies do not
 *  resolve, or a fixed word its family lacks. */
export type RunTermGap = {
  family: 'entry' | RunWordFamily
  word: string
  /** As `Vocabulary.name`, for an entry. */
  vocabulary?: string
  /** As `Run.engine.version`. */
  engineVersion?: string
}

/** An entry id as a member reads it. `text` is never the id. */
export type EntryReading = {
  text: string
  /** The live entry it settled on, after folding retired ids; empty for any
   *  other status. */
  id: string
  status: 'listed' | 'retired' | 'unknown' | 'pending' | 'unread'
  /** Set when the given id is itself retired: its reason, in plain words. */
  retired?: { reason: string; text: string }
}

export type RunTerms = {
  entry(vocabulary: string, id: string): EntryReading
  value(value: RunValue, options?: { term?: 'label' | 'printed' }): string
  mode(field: RunField): string
  reviewKind(kind: string): string
  retiredReason(reason: string): string
  /** A value's certainty: its `Value.kind` where it is `Missing`, or its
   *  `Confidence.grade`, empty where it has none. */
  certainty(word: string): string
  tier(tier: string): string
}

const UNKNOWN_TERM = 'Unknown term'
const RETIRED_TERM = 'Retired term'
const PENDING_TERM = 'Not yet in the list'
const UNKNOWN_WORD = 'Unknown'
const NOT_GIVEN = 'Not given'

/** The reader of one run's terms. */
export function runTerms(input: {
  /** Left out when the run's vocabularies were not read. */
  vocabularies?: readonly RunVocabulary[]
  engineVersion?: string
  report?: (gap: RunTermGap) => void
}): RunTerms {
  const report =
    input.report ??
    ((g: RunTermGap) => console.warn('runTerms has no words for', g))
  const reported = new Set<string>()
  const gap = (g: Omit<RunTermGap, 'engineVersion'>): void => {
    const key = `${g.family}\u0000${g.vocabulary ?? ''}\u0000${g.word}`
    if (reported.has(key)) return
    reported.add(key)
    report(
      input.engineVersion === undefined
        ? g
        : { ...g, engineVersion: input.engineVersion },
    )
  }
  const indexes = new Map<
    RunVocabulary,
    {
      entries: Map<string, RunVocabulary['entries'][number]>
      retirements: Map<string, RunVocabulary['retired'][number]>
    }
  >()
  const indexed = (v: RunVocabulary) => {
    let at = indexes.get(v)
    if (!at) {
      const retirements = new Map<string, RunVocabulary['retired'][number]>()
      for (const r of v.retired)
        if (!retirements.has(r.oldId)) retirements.set(r.oldId, r)
      at = { entries: new Map(v.entries.map((e) => [e.id, e])), retirements }
      indexes.set(v, at)
    }
    return at
  }
  const byName = input.vocabularies
    ? new Map(input.vocabularies.map((v) => [v.name, v]))
    : undefined

  const fixed = (family: RunWordFamily, word: string): string => {
    const words = RUN_WORDS[family].words
    if (Object.hasOwn(words, word)) return words[word]!
    gap({ family, word })
    return UNKNOWN_WORD
  }

  const entry = (vocabulary: string, id: string): EntryReading => {
    if (id === '') return { text: PENDING_TERM, id: '', status: 'pending' }
    if (!byName) return { text: UNKNOWN_TERM, id: '', status: 'unread' }
    const vocab = byName.get(vocabulary)
    const unknown = (): EntryReading => {
      gap({ family: 'entry', word: id, vocabulary })
      return { text: UNKNOWN_TERM, id: '', status: 'unknown' }
    }
    if (!vocab) return unknown()
    const { entries, retirements } = indexed(vocab)
    const live = (at: string) => entries.get(at)
    const retiredOf = (at: string) => retirements.get(at)

    const own = live(id)
    if (own) return { text: own.label, id: own.id, status: 'listed' }
    const first = retiredOf(id)
    if (!first) return unknown()
    const retired = {
      reason: first.reason,
      text: fixed('retiredReason', first.reason),
    }
    const seen = new Set([id])
    let at = first
    for (;;) {
      const next = at.replacedBy
      const found = next === '' ? undefined : live(next)
      if (found)
        return { text: found.label, id: found.id, status: 'listed', retired }
      const step = next === '' || seen.has(next) ? undefined : retiredOf(next)
      if (!step) break
      seen.add(next)
      at = step
    }
    gap({ family: 'entry', word: id, vocabulary })
    return { text: RETIRED_TERM, id: '', status: 'retired', retired }
  }

  const term = (
    t: NonNullable<RunValue['term']>,
    by: 'label' | 'printed',
  ): string => {
    if (by === 'printed' && t.printed !== '') return t.printed
    const read = entry(t.vocabulary, t.id)
    if (by === 'label' && read.status === 'listed') return read.text
    if (by === 'label' && t.printed !== '') return t.printed
    return read.text
  }

  const bound = (b?: { asPrinted: string; value: string }): string =>
    b ? b.asPrinted || b.value : ''

  const spaced = (word: string): string => {
    const w = plain(word)
    return w.charAt(0).toUpperCase() + w.slice(1)
  }

  const missing = (reason: string): string => spaced(reason) || NOT_GIVEN

  const quantityText = (q: NonNullable<RunValue['quantity']>): string => {
    const lo = bound(q.lower)
    const hi = bound(q.upper)
    if (lo && hi) return `${lo}–${hi}`
    if (lo) return `≥ ${lo}`
    if (hi) return `≤ ${hi}`
    return q.value
  }

  const value: RunTerms['value'] = (v, options) => {
    switch (v.kind) {
      case 'Text':
        return v.text
      case 'Number':
        return v.number
      case 'Flag':
        return v.flag ? 'Yes' : 'No'
      case 'Term':
        return v.term ? term(v.term, options?.term ?? 'label') : UNKNOWN_TERM
      case 'Quantity': {
        const q = v.quantity
        if (!q) return ''
        if (q.asPrinted !== '') return q.asPrinted
        const scale = plain(q.scale)
        const read = quantityText(q)
        return read !== '' && scale !== '' ? `${read} (${scale})` : read
      }
      case 'Missing':
        return missing(v.missing)
      case 'Unspecified':
        return ''
    }
  }

  return {
    entry,
    value,
    mode: (field) =>
      field.computed
        ? fixed('mode', 'computed')
        : field.mode === ''
          ? ''
          : fixed('mode', field.mode),
    reviewKind: (kind) => fixed('reviewKind', kind),
    retiredReason: (reason) => fixed('retiredReason', reason),
    certainty: (word) => fixed('certainty', word),
    tier: spaced,
  }
}

function plain(name: string): string {
  return name.replaceAll('_', ' ').trim()
}

/** An entity's fields' names for a member, in their order: as
 *  `fieldDisplayNames` gives them, underscores as spaces. A name that is shared
 *  is spelled whole, as its field is, and a name still shared after that is
 *  its raw field name, underscores kept. Raw names are distinct within an
 *  entity, so no two of its fields share a name here. */
export function runFieldNames(
  entityName: string,
  fieldNames: readonly string[],
): string[] {
  const shown = fieldDisplayNames(entityName, fieldNames).map(plain)
  const whole = shown.map((name, i) =>
    isShared(shown, i) ? plain(fieldNames[i]!) : name,
  )
  return whole.map((name, i) => (isShared(whole, i) ? fieldNames[i]! : name))
}

function isShared(names: readonly string[], i: number): boolean {
  return names.some((other, j) => j !== i && other === names[i])
}

export function runEntityName(entityName: string): string {
  return plain(entityName)
}
