import {
  useEffect,
  useRef,
  useState,
  type CompositionEvent,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'

/** How long an update of a composition waits before it may report, so a
 *  romaji "k" is dropped by the "か" that follows it. */
const SETTLE = 120

/** What marks a syllable boundary in a composition's preedit ("ni hao"). */
const SEPARATOR = /\s/u

type Own = {
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void
  onCompositionStart?: (event: CompositionEvent<HTMLInputElement>) => void
  onCompositionEnd?: (event: CompositionEvent<HTMLInputElement>) => void
}

/** Sits between an input's text and what it reports. The input keeps every
 *  fragment; only the report is held. A composition is held until it ends
 *  unless it is a keystroke composition, every update of which appends to
 *  the text before it, with no whitespace in what it appends, or deletes
 *  from its end, as a Latin word typed on a composing keyboard does: that
 *  reports each update, at most one settle late. Kana and hangul replace
 *  their preedit, whitespace is a syllable boundary, and a desktop IME's
 *  keydowns carry `Process`; each holds the composition to its end. Pinyin's
 *  Latin preedit, apostrophes included, reports like a keyboard until one of
 *  those shows it.
 *
 *  Engines differ in the order of the last `input` and `compositionend`, and
 *  a `compositionend` may never come, so a composition's own final pair
 *  reports once, `compositionend` and blur report the input's own value, and
 *  a change outside a composition always reports.
 *
 *  `feed` takes each change of the text; `live` is the text to show while a
 *  composition runs, else `null`; `on(own)` returns the input's handlers
 *  chained after `own`; `reset` drops the state where the text is set apart
 *  from typing. */
export function useComposedText(report: (text: string) => void) {
  const [live, setLive] = useState<string | null>(null)
  const latest = useRef(report)
  useEffect(() => {
    latest.current = report
  })
  const run = useRef({
    composing: false,
    held: false,
    process: false,
    prev: '',
    pending: null as string | null,
    reported: null as string | null,
    ended: null as string | null,
    saying: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
  })

  const say = (text: string) => {
    run.current.reported = text
    // A report may set the text it reports back into the input.
    run.current.saying = true
    try {
      latest.current(text)
    } finally {
      run.current.saying = false
    }
  }
  const drop = () => {
    clearTimeout(run.current.timer)
    run.current.timer = undefined
    run.current.pending = null
  }
  const hold = () => {
    run.current.held = true
    drop()
  }
  const stop = () => {
    drop()
    Object.assign(run.current, {
      composing: false,
      held: false,
      process: false,
    })
    setLive(null)
  }
  useEffect(() => () => clearTimeout(run.current.timer), [])

  const feed = (text: string) => {
    const r = run.current
    if (r.saying) return
    if (!r.composing) {
      setLive(null)
      // The last `input` after `compositionend` carries the word it reported.
      const final = r.ended === text
      r.ended = null
      if (!final) say(text)
      return
    }
    setLive(text)
    if (r.held) return
    const appended = text.startsWith(r.prev) ? text.slice(r.prev.length) : null
    const deleted = r.prev.startsWith(text)
    r.prev = text
    if (!deleted && (appended === null || SEPARATOR.test(appended))) {
      hold()
      return
    }
    r.pending = text
    r.timer ??= setTimeout(() => {
      r.timer = undefined
      const text = r.pending
      r.pending = null
      if (!r.held && text !== null && r.reported !== text) say(text)
    }, SETTLE)
  }

  const reset = () => {
    stop()
    Object.assign(run.current, { reported: null, ended: null })
  }

  const on = (own: Own = {}) => ({
    onCompositionStart: (event: CompositionEvent<HTMLInputElement>) => {
      own.onCompositionStart?.(event)
      const r = run.current
      drop()
      const value = event.currentTarget.value
      Object.assign(r, {
        composing: true,
        held: r.process,
        prev: value,
        reported: value,
        ended: null,
      })
    },
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => {
      own.onCompositionEnd?.(event)
      stop()
      const value = event.currentTarget.value
      if (run.current.reported !== value) say(value)
      run.current.ended = value
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      own.onKeyDown?.(event)
      const r = run.current
      if (event.key === 'Process') {
        r.process = true
        if (r.composing) hold()
      }
    },
    onBlur: (event: FocusEvent<HTMLInputElement>) => {
      own.onBlur?.(event)
      const composing = run.current.composing
      stop()
      const value = event.currentTarget.value
      if (composing && run.current.reported !== value) say(value)
      Object.assign(run.current, { reported: null, ended: null })
    },
  })

  return { live, feed, reset, on }
}
