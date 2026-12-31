import type { Locator } from '@playwright/test'

/** Composes each of `steps` into `field` in turn, as an IME shows a word
 *  forming: inputs that are still composing. */
export const compose = (field: Locator, steps: string[]) =>
  field.evaluate((el: HTMLInputElement, steps) => {
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!
    if (steps.length)
      el.dispatchEvent(
        new CompositionEvent('compositionstart', { bubbles: true }),
      )
    for (const data of steps) {
      set.call(el, data)
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          data,
          isComposing: true,
          inputType: 'insertCompositionText',
        }),
      )
    }
  }, steps)

/** Ends the composition in `field` on its text, then, as WebKit does where
 *  `webkit`, inputs that text once more, not composing. */
export const endComposition = (field: Locator, webkit = false) =>
  field.evaluate((el: HTMLInputElement, webkit) => {
    el.dispatchEvent(
      new CompositionEvent('compositionend', { bubbles: true, data: el.value }),
    )
    if (webkit)
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          data: el.value,
          inputType: 'insertText',
        }),
      )
  }, webkit)
