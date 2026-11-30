// A scanline rasteriser: exact signed area per pixel, so edges are antialiased
// and the result is the same on every run. Its text is Liberation Sans, whose
// outlines pdf.js ships for Helvetica.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import fontkit from '@pdf-lib/fontkit'

const font = (name) =>
  fontkit.create(
    readFileSync(
      createRequire(import.meta.url).resolve(
        `pdfjs-dist/standard_fonts/${name}.ttf`,
      ),
    ),
  )

const FACES = {
  helv: font('LiberationSans-Regular'),
  helvB: font('LiberationSans-Bold'),
}

export class Ink {
  constructor(width, height) {
    this.width = width
    this.height = height
    this.stride = width + 3
    this.area = new Float64Array(this.stride * height)
  }

  /** Accumulates the signed area to the right of the edge (x0, y0) to (x1, y1). */
  edge(x0, y0, x1, y1, weight = 1) {
    if (y0 === y1) return
    const sign = y0 < y1 ? 1 : -1
    if (sign < 0) [x0, y0, x1, y1] = [x1, y1, x0, y0]
    const slope = (x1 - x0) / (y1 - y0)
    let x = x0
    let top = y0
    if (top < 0) {
      x -= top * slope
      top = 0
    }
    const { width, area, stride } = this
    for (
      let y = Math.floor(top);
      y < Math.min(this.height, Math.ceil(y1));
      y++
    ) {
      const dy = Math.min(y + 1, y1) - Math.max(y, top)
      const next = x + slope * dy
      const d = dy * sign * weight
      const row = y * stride
      const a = Math.min(Math.max(Math.min(x, next), 0), width)
      const b = Math.min(Math.max(Math.max(x, next), 0), width)
      const left = Math.floor(a)
      const right = Math.ceil(b)
      if (right <= left + 1) {
        const mid = (a + b) / 2 - left
        area[row + left] += d - d * mid
        area[row + left + 1] += d * mid
      } else {
        const s = 1 / (b - a)
        const first = 0.5 * s * (1 - (a - left)) * (1 - (a - left))
        const last = 0.5 * s * (b - right + 1) * (b - right + 1)
        area[row + left] += d * first
        if (right === left + 2) {
          area[row + left + 1] += d * (1 - first - last)
        } else {
          const second = s * (1.5 - (a - left))
          area[row + left + 1] += d * (second - first)
          for (let i = left + 2; i < right - 1; i++) area[row + i] += d * s
          const rest = second + (right - left - 3) * s
          area[row + right - 1] += d * (1 - rest - last)
        }
        area[row + right] += d * last
      }
      x = next
    }
  }

  /** Fills a polygon, wound the way the glyph outlines are. */
  polygon(points, weight = 1) {
    let turn = 0
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i]
      const [x1, y1] = points[(i + 1) % points.length]
      turn += x0 * y1 - x1 * y0
    }
    const ring = turn < 0 ? [...points].reverse() : points
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i]
      const [x1, y1] = ring[(i + 1) % ring.length]
      this.edge(x0, y0, x1, y1, weight)
    }
  }

  /** Strokes a polyline `width` wide, a quad to each segment. */
  line(points, width, weight = 1) {
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1]
      const [x1, y1] = points[i]
      const length = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0))
      if (!length) continue
      const [nx, ny] = [
        ((y1 - y0) / length) * (width / 2),
        ((x0 - x1) / length) * (width / 2),
      ]
      this.polygon(
        [
          [x0 + nx, y0 + ny],
          [x1 + nx, y1 + ny],
          [x1 - nx, y1 - ny],
          [x0 - nx, y0 - ny],
        ],
        weight,
      )
    }
  }

  /** Draws `text` with its baseline start at (x, y); `face` is a display-list font. */
  text(face, text, x, y, size) {
    const { glyphs, positions } = FACES[face].layout(text)
    const k = size / FACES[face].unitsPerEm
    let pen = x
    glyphs.forEach((glyph, i) => {
      const at = pen + positions[i].xOffset * k
      const point = (cx, cy) => [at + cx * k, y - cy * k]
      let here
      let contour = []
      for (const { command, args: a } of glyph.path.commands) {
        if (command === 'moveTo') {
          here = point(a[0], a[1])
          contour = [here]
        } else if (command === 'lineTo') {
          here = point(a[0], a[1])
          contour.push(here)
        } else if (command === 'quadraticCurveTo') {
          const [p1, p2] = [point(a[0], a[1]), point(a[2], a[3])]
          for (let t = 1; t <= 4; t++) {
            const u = t / 4
            const v = 1 - u
            contour.push([
              v * v * here[0] + 2 * v * u * p1[0] + u * u * p2[0],
              v * v * here[1] + 2 * v * u * p1[1] + u * u * p2[1],
            ])
          }
          here = p2
        } else if (command === 'bezierCurveTo') {
          const [p1, p2, p3] = [
            point(a[0], a[1]),
            point(a[2], a[3]),
            point(a[4], a[5]),
          ]
          for (let t = 1; t <= 6; t++) {
            const u = t / 6
            const v = 1 - u
            contour.push([
              v * v * v * here[0] +
                3 * v * v * u * p1[0] +
                3 * v * u * u * p2[0] +
                u * u * u * p3[0],
              v * v * v * here[1] +
                3 * v * v * u * p1[1] +
                3 * v * u * u * p2[1] +
                u * u * u * p3[1],
            ])
          }
          here = p3
        } else if (command === 'closePath') {
          this.contour(contour)
        }
      }
      pen += positions[i].xAdvance * k
    })
  }

  /** A glyph's contour: its winding is the outline's own, so counters stay open. */
  contour(points) {
    for (let i = 0; i < points.length; i++) {
      const [x0, y0] = points[i]
      const [x1, y1] = points[(i + 1) % points.length]
      this.edge(x0, y0, x1, y1)
    }
  }

  /** Ink from 0 to 1 for every pixel. */
  coverage() {
    const out = new Float64Array(this.width * this.height)
    for (let y = 0; y < this.height; y++) {
      let sum = 0
      for (let x = 0; x < this.width; x++) {
        sum += this.area[y * this.stride + x]
        out[y * this.width + x] = Math.min(1, Math.abs(sum))
      }
    }
    return out
  }
}

/** The ink of a page's display list at `k` pixels a point. */
export function inkOf(page, k) {
  const ink = new Ink(Math.round(page.w * k), Math.round(page.h * k))
  for (const item of page.items) {
    if (item.t === 'text') {
      const words = item.words ?? [{ text: item.str, x0: item.x }]
      for (const { text, x0 } of words)
        ink.text(item.font, text, x0 * k, item.base * k, item.size * k)
    } else if (item.t === 'fill') {
      ink.polygon(
        item.points.map(([x, y]) => [x * k, y * k]),
        1 - item.gray,
      )
    } else {
      ink.line(
        item.points.map(([x, y]) => [x * k, y * k]),
        item.width * k,
        1 - item.gray,
      )
    }
  }
  return ink
}
