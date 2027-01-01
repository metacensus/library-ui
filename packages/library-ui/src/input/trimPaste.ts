import type { ClipboardEvent } from 'react'

/** The room `maxLength` leaves in `el` once its selection is replaced;
 *  `Infinity` with no limit. */
export function room(el: HTMLInputElement | HTMLTextAreaElement) {
  return el.maxLength < 0
    ? Infinity
    : el.maxLength -
        el.value.length +
        (el.selectionEnd ?? 0) -
        (el.selectionStart ?? 0)
}

/** Inserts pasted text without the whitespace at its ends, where it had any;
 *  the rest of the field, and the text between the ends, stay as they are.
 *  The text is cut to the room the field's `maxLength` leaves, short of half
 *  an emoji. A controlled caller that refuses the edit hears `onChange` twice,
 *  the field unchanged both times. */
export function trimPaste(e: ClipboardEvent<HTMLInputElement>) {
  if (e.defaultPrevented) return
  const raw = e.clipboardData.getData('text')
  const trimmed = raw.trim()
  if (trimmed === raw || trimmed === '') return
  e.preventDefault()
  const input = e.currentTarget
  const before = input.value
  const start = input.selectionStart ?? 0
  const end = input.selectionEnd ?? 0
  let cut = trimmed.slice(0, Math.max(0, room(input)))
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1)
  const expected = before.slice(0, start) + cut + before.slice(end)
  // insertText keeps the undo history. Where an engine leaves the field alone
  // although it should change, setRangeText applies the text, and the input
  // event tells React. A field the engine changed, as a caller's `onChange`
  // may, is left as it is.
  document.execCommand('insertText', false, cut)
  if (input.value !== before || expected === before) return
  input.setRangeText(cut, start, end, 'end')
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
