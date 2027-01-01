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

/** Starts a composition in `input` and runs each update of `steps`: a
 *  `keydown`, `beforeinput`, `compositionupdate` and `input`, and returns
 *  the time each update was made, read in the page. It leaves the composition
 *  running. */
export const compose = (
  input: Locator,
  { steps, gap = 0, process = true }: Steps,
) =>
  input.evaluate(
    async (el: HTMLInputElement, { steps, gap, process }) => {
      // Sets the text as the browser's own typing does, past React's value tracking.
      const write = (text: string) =>
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(el, text)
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
        const update = { data: text, inputType: 'insertCompositionText' }
        el.dispatchEvent(
          new InputEvent('beforeinput', {
            ...update,
            isComposing: true,
            bubbles: true,
          }),
        )
        el.dispatchEvent(
          new CompositionEvent('compositionupdate', {
            data: text,
            bubbles: true,
          }),
        )
        el.dispatchEvent(
          new InputEvent('input', {
            ...update,
            isComposing: true,
            bubbles: true,
          }),
        )
      }
      return stamps
    },
    { steps, gap, process },
  )

/** Ends the composition in `input` with `commit` as its whole text, its last
 *  `input` and `compositionend` in `order`. */
export const end = (input: Locator, commit: string, order: Order) =>
  input.evaluate(
    (el: HTMLInputElement, { commit, order }) => {
      // Sets the text as the browser's own typing does, past React's value tracking.
      const write = (text: string) =>
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(el, text)
      write(commit)
      const data = {
        data: commit,
        inputType: 'insertCompositionText',
        bubbles: true,
      }
      const finish = () =>
        el.dispatchEvent(
          new CompositionEvent('compositionend', {
            data: commit,
            bubbles: true,
          }),
        )
      const last = (isComposing: boolean) =>
        el.dispatchEvent(new InputEvent('input', { ...data, isComposing }))
      if (order === 'input-then-end') {
        last(true)
        finish()
      } else if (order === 'end-then-input') {
        finish()
        last(false)
      } else finish()
    },
    { commit, order },
  )
