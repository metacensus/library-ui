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
  if (document.execCommand('insertText', false, trimmed)) return
  input.setRangeText(
    trimmed,
    input.selectionStart ?? 0,
    input.selectionEnd ?? 0,
    'end',
  )
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
