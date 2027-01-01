import type { Locator } from '@playwright/test'

/** How an engine orders a composition's last `input` and its `compositionend`:
 *  Chromium's `input` with `isComposing` first; Firefox's and WebKit's
 *  `compositionend` first, then the last `input` with `isComposing` false; or
 *  no last `input`, as where a `compositionend` is all that comes. The hook's
 *  rule holds in any order, so each runs in every engine. */
export const orders = ['input-then-end', 'end-then-input', 'end-only'] as const
export type Order = (typeof orders)[number]

type Steps = {
  /** The whole text after each update of the preedit. */
  steps: string[]
  /** The milliseconds between two updates, slept in the page. */
  gap?: number
  /** Each update follows a `Process` keydown, as a desktop IME's do. */
  process?: boolean
}

type Job =
  | ({ kind: 'compose' } & Required<Steps>)
  | { kind: 'end'; commit: string; order: Order }

/** Runs `job` in the page, where the text is set as the browser's own typing
 *  does, past React's value tracking. */
const drive = (input: Locator, job: Job) =>
  input.evaluate(async (el: HTMLInputElement, job) => {
    const write = (text: string) =>
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value',
      )!.set!.call(el, text)
    const composition = (type: string, data: string) =>
      el.dispatchEvent(new CompositionEvent(type, { data, bubbles: true }))
    const fire = (type: string, data: string, isComposing: boolean) =>
      el.dispatchEvent(
        new InputEvent(type, {
          data,
          inputType: 'insertCompositionText',
          isComposing,
          bubbles: true,
        }),
      )
    if (job.kind === 'end') {
      const { commit, order } = job
      write(commit)
      if (order === 'input-then-end') {
        fire('input', commit, true)
        composition('compositionend', commit)
      } else if (order === 'end-then-input') {
        composition('compositionend', commit)
        fire('input', commit, false)
      } else composition('compositionend', commit)
      return []
    }
    const { steps, gap, process } = job
    const stamps: number[] = []
    el.dispatchEvent(
      new CompositionEvent('compositionstart', { bubbles: true }),
    )
    for (const [i, text] of steps.entries()) {
      if (i && gap) await new Promise((done) => setTimeout(done, gap))
      stamps.push(performance.now())
      if (process)
        el.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Process',
            keyCode: 229,
            bubbles: true,
            cancelable: true,
          }),
        )
      write(text)
      fire('beforeinput', text, true)
      composition('compositionupdate', text)
      fire('input', text, true)
    }
    return stamps
  }, job)

/** Starts a composition in `input` and runs each update of `steps`: a
 *  `keydown`, `beforeinput`, `compositionupdate` and `input`, and returns
 *  the time each update was made, read in the page. It leaves the composition
 *  running. */
export const compose = (
  input: Locator,
  { steps, gap = 0, process = true }: Steps,
) => drive(input, { kind: 'compose', steps, gap, process })

/** Ends the composition in `input` with `commit` as its whole text, its last
 *  `input` and `compositionend` in `order`. */
export const end = (input: Locator, commit: string, order: Order) =>
  drive(input, { kind: 'end', commit, order })
