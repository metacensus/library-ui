// A poor photocopy of a page's ink: skew, blur, uneven toner, dust and a spine
// shadow. A rotation is built from a chosen tangent, so the arithmetic is
// + - * / and sqrt, which every platform rounds alike.
import { stream } from './words.mjs'

/** The cosine and sine of a turn of tangent `tan`. */
export function rotation(tan) {
  const c = 1 / Math.sqrt(1 + tan * tan)
  return { c, s: tan * c }
}

/**
 * Where a point of the page, in points and y-down, lands after the skew: a
 * turn of `tan` about the page's centre, then a shift of (dx, dy) points.
 * `size` is the scan's [width, height] in pixels, `k` its pixels per point.
 */
export function skew({ tan, dx, dy }, [width, height], k) {
  const { c, s } = rotation(tan)
  const [cx, cy] = [width / (2 * k), height / (2 * k)]
  return ([x, y]) => [
    cx + dx + c * (x - cx) - s * (y - cy),
    cy + dy + s * (x - cx) + c * (y - cy),
  ]
}

/** `ink`, 0 to 1 a pixel, resampled under `skew`'s map. */
function turn(ink, [width, height], k, { tan, dx, dy }) {
  const { c, s } = rotation(tan)
  const [cx, cy] = [width / 2, height / 2]
  const out = new Float64Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x - cx - dx * k
      const v = y - cy - dy * k
      const sx = cx + u * c + v * s
      const sy = cy - u * s + v * c
      if (sx < 0 || sy < 0 || sx >= width - 1 || sy >= height - 1) continue
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const fx = sx - x0
      const fy = sy - y0
      const i = y0 * width + x0
      out[y * width + x] =
        (ink[i] * (1 - fx) + ink[i + 1] * fx) * (1 - fy) +
        (ink[i + width] * (1 - fx) + ink[i + width + 1] * fx) * fy
    }
  }
  return out
}

/** One [1 2 1] pass along each axis. */
function blur(src, width, height) {
  const across = new Float64Array(src.length)
  const out = new Float64Array(src.length)
  for (let y = 0; y < height; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      across[i] = (src[i - 1] + 2 * src[i] + src[i + 1]) / 4
    }
  for (let y = 1; y < height - 1; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      out[i] = (across[i - width] + 2 * across[i] + across[i + width]) / 4
    }
  return out
}

/**
 * The 8-bit gray page of one pass of the copier over `ink`, `width` by `height`
 * pixels at `k` a point. `toner` is the weakest the toner runs, 0 to 1; `lo`
 * and `span` set where a soft threshold cuts faint ink.
 */
export function photocopy(
  ink,
  [width, height],
  k,
  { seed, tan, dx, dy, toner = 0.7, lo = 0.12, span = 0.4, dust = 0.0004 },
) {
  const rnd = stream(seed, 'copy')
  const size = [width, height]
  const img = blur(turn(ink, size, k, { tan, dx, dy }), width, height)

  // Toner: value noise on a 90 px grid, and slow streaks down the page.
  const cell = 90
  const gw = Math.ceil(width / cell) + 2
  const gh = Math.ceil(height / cell) + 2
  const grid = Array.from(
    { length: gw * gh },
    () => toner + (1 - toner) * rnd(),
  )
  const streak = new Float64Array(width)
  let walk = 0
  for (let x = 0; x < width; x++) {
    walk = walk * 0.97 + (rnd() - 0.5) * 0.05
    streak[x] = walk + (rnd() < 0.0035 ? -0.2 * rnd() : 0)
  }

  const out = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    const y0 = Math.floor(y / cell)
    const fy = y / cell - y0
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x / cell)
      const fx = x / cell - x0
      const g = (a, b) => grid[(y0 + b) * gw + x0 + a]
      const t =
        (g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) +
        (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy
      let v = img[y * width + x] * (t + streak[x])
      v = Math.min(1, Math.max(0, (v - lo) / span))
      v = v * v * (3 - 2 * v)
      // Paper grain: four uniforms sum to nearly a bell.
      const grain = (rnd() + rnd() + rnd() + rnd() - 2) * 0.03
      out[y * width + x] = Math.round(
        255 * Math.min(1, Math.max(0, 0.95 - 0.9 * v + grain)),
      )
    }
  }

  // Dust specks of one to three pixels.
  for (let n = Math.round(width * height * dust); n > 0; n--) {
    const x = Math.floor(rnd() * (width - 3))
    const y = Math.floor(rnd() * (height - 3))
    const r = rnd() < 0.8 ? 1 : 2
    const dark = Math.round(40 + 120 * rnd())
    for (let j = 0; j < r; j++)
      for (let i = 0; i < r + (rnd() < 0.5 ? 1 : 0); i++) {
        const at = (y + j) * width + x + i
        out[at] = Math.min(out[at], dark)
      }
  }

  // The spine's shadow down the left edge.
  const edge = Math.round(2.4 * k)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < edge; x++) {
      const shade = (edge - x) / edge
      out[y * width + x] = Math.round(
        out[y * width + x] * (1 - 0.5 * shade * shade),
      )
    }
  return out
}

/** The ink a copy shows, for copying again. */
export function inkFrom(gray) {
  return Float64Array.from(gray, (v) =>
    Math.min(1, Math.max(0, (0.95 - v / 255) / 0.9)),
  )
}
