import { useEffect, useRef, useState, type RefObject } from 'react'

/** What an Escape can dismiss. A `tooltip`, `popover`, `drawer` and `focus`
 *  (a Dialog, whose deeper content is a breadcrumb level within it) is open one
 *  at a time. A `field` is what
 *  Escape settles in place, such as a Combobox's list or a SearchInput's text,
 *  and stacks above what holds it. */
export type OverlayKind = 'tooltip' | 'popover' | 'drawer' | 'focus' | 'field'

type Entry = {
  kind: OverlayKind
  /** Absent where the overlay closes itself on Escape, as a native dialog. */
  /** `replaced` is true when another overlay of its kind opens, which closes
   *  it whole rather than stepping it back. */
  close?: (replaced?: boolean) => void
  trigger?: RefObject<HTMLElement | null>
}

const stack: Entry[] = []
const one = new Set<OverlayKind>(['tooltip', 'popover', 'drawer', 'focus'])

// First in the capture phase, so the topmost overlay is the only one the key
// reaches. A key that ends an IME composition is the IME's.
const escape = (e: KeyboardEvent) => {
  const top = stack.at(-1)
  if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || !top?.close)
    return
  e.preventDefault()
  e.stopPropagation()
  top.close()
  top.trigger?.current?.focus({ preventScroll: true })
}

/** Holds an overlay in the one stack while `open`. Escape closes the topmost
 *  by `close` and returns focus to `trigger`; opening an overlay of a kind
 *  that is open one at a time closes the one before it. */
export function useOverlay(
  kind: OverlayKind,
  open: boolean,
  { close, trigger }: Pick<Entry, 'close' | 'trigger'> = {},
) {
  const latest = useRef({ close, trigger })
  useEffect(() => {
    latest.current = { close, trigger }
  })
  const closes = close !== undefined
  useEffect(() => {
    if (!open) return
    const entry: Entry = {
      kind,
      close: closes
        ? (replaced) => latest.current.close?.(replaced)
        : undefined,
      get trigger() {
        return latest.current.trigger
      },
    }
    if (one.has(kind))
      for (const other of [...stack])
        if (other.kind === kind) other.close?.(true)
    if (stack.length === 0) document.addEventListener('keydown', escape, true)
    stack.push(entry)
    return () => {
      stack.splice(stack.indexOf(entry), 1)
      if (stack.length === 0)
        document.removeEventListener('keydown', escape, true)
    }
  }, [kind, open, closes])
}

/** The open state of a React Aria trigger, held in the stack: spread it on
 *  `DialogTrigger`, `MenuTrigger` or `TooltipTrigger`. */
export function useOverlayState(kind: OverlayKind) {
  const [isOpen, onOpenChange] = useState(false)
  useOverlay(kind, isOpen, { close: () => onOpenChange(false) })
  return { isOpen, onOpenChange }
}
