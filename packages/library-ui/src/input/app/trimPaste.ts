import type { ClipboardEvent } from 'react'

/** Inserts pasted text without the whitespace at its ends, where it had any;
 *  the rest of the field, and the text between the ends, stay as they are. */
export function trimPaste(e: ClipboardEvent<HTMLInputElement>) {
  if (e.defaultPrevented) return
  const raw = e.clipboardData.getData('text')
  const trimmed = raw.trim()
  if (trimmed === raw || trimmed === '') return
  e.preventDefault()
  const input = e.currentTarget
  // insertText keeps the undo history; where an engine does not apply it to
  // the field, setRangeText does, and the input event tells React.
  const before = input.value
  const start = input.selectionStart ?? 0
  const end = input.selectionEnd ?? 0
  const expected = before.slice(0, start) + trimmed + before.slice(end)
  document.execCommand('insertText', false, trimmed)
  if (input.value === expected) return
  input.setRangeText(trimmed, start, end, 'end')
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
