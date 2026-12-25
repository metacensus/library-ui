import { useLayoutEffect, useState, type RefObject } from 'react'

/** Calls `done` once every animation and transition running on `el` has
 *  finished, at once when none is, as React Aria waits on an exiting popover;
 *  at the latest when the longest should have ended, since a page that paints
 *  no frames advances none. Returns what stops the wait. */
export function afterAnimations(el: Element | null, done: () => void) {
  // An endless animation, a spinner's, would hold it forever: only finite
  // ones are waited on.
  const running =
    el && 'getAnimations' in el
      ? el
          .getAnimations()
          .filter(
            (a) =>
              a.playState === 'running' &&
              Number.isFinite(Number(a.effect?.getComputedTiming().endTime)),
          )
      : []
  if (running.length === 0) {
    done()
    return () => {}
  }
  let live = true
  const end = () => {
    if (!live) return
    live = false
    clearTimeout(latest)
    done()
  }
  const longest = Math.max(
    ...running.map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0)),
  )
  const latest = setTimeout(end, longest + 50)
  void Promise.all(running.map((a) => a.finished))
    .catch(() => {})
    .then(end)
  return () => {
    live = false
    clearTimeout(latest)
  }
}

/** Keeps an element `ref` holds mounted while its exit plays: `open` going
 *  false leaves it `present` and `exiting` until the animations its
 *  `[data-exiting]` style starts have finished, and `open` going true again
 *  ends the exit at once. Nothing else waits on it, so a caller's focus and
 *  callbacks keep `open`'s timing. */
export function useExit(open: boolean, ref: RefObject<Element | null>) {
  const [held, setHeld] = useState(false)
  const [was, setWas] = useState(open)
  if (was !== open) {
    setWas(open)
    setHeld(!open)
  }
  const exiting = !open && held
  useLayoutEffect(() => {
    if (!exiting) return
    return afterAnimations(ref.current, () => setHeld(false))
  }, [exiting, ref])
  return { present: open || exiting, exiting }
}
