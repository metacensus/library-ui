import type { Locator } from '@playwright/test'

/** Pastes `text` into `field`, as the clipboard would. The data is defined on
 *  the event itself, as Firefox's `ClipboardEvent` constructor drops it. */
export const paste = (field: Locator, text: string) =>
  field.evaluate((el, text) => {
    const data = new DataTransfer()
    data.setData('text', text)
    const event = new ClipboardEvent('paste', {
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(event, 'clipboardData', { value: data })
    el.dispatchEvent(event)
  }, text)
