/** The corpus's font size over 4, in pt. */
export const quarterEm = 24 / 4

/** How far apart, in pt, the bounds of two sets of quads lie at most. */
export function off(a, b) {
  const bounds = (quads) => {
    const xs = quads.flatMap(({ points }) => points.filter((_, i) => !(i % 2)))
    const ys = quads.flatMap(({ points }) => points.filter((_, i) => i % 2))
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const [x, y] = [bounds(a), bounds(b)]
  return Math.max(...x.map((v, i) => Math.abs(v - y[i])))
}
