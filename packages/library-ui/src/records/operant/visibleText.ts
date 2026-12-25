// The control characters, and the bidirectional controls.
const HIDDEN = /[\p{Cc}\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu

/** Text from outside with its invisible characters shown as `\u{XXXX}`: the
 *  bidirectional controls, which can reorder what follows them, and the
 *  control characters other than newline and tab. */
export function visibleText(s: string): string {
  return s.replace(HIDDEN, (c) =>
    c === '\n' || c === '\t'
      ? c
      : `\\u{${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}}`,
  )
}
