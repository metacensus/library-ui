/** The word for `n` of a thing: `one` for exactly 1, else `many`. */
export const plural = (n: number, one: string, many: string): string =>
  n === 1 ? one : many

/** `n` and the word for it, "1 paper" or "3 papers"; `many` is `one` and an
 *  "s" unless given. */
export const counted = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${plural(n, one, many)}`
