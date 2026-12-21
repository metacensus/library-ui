import { icon } from './icon.js'

const OUTLINE =
  'M10.99 9.4A5.92 5.92 0 1 1 14.6 13.01L12.84 14.77L10.71 14.45L11.04 16.57L8.91 16.25L9.23 18.38L7.11 18.05L7.43 20.18L5.11 22.5L1.89 22.11L1.5 18.89Z'
const HOLE =
  'M16.83 7.17A1.73 1.73 0 1 0 19.28 4.72A1.73 1.73 0 1 0 16.83 7.17Z'
/** The rail cut along the blade, set in by what the 85% scale takes away. */
const RAIL = 'M11.027 11.027L3.532 18.522L3.432 20.119L11.776 11.776Z'

/** The ring is a circle of 8.5 units through both holes. Each piece below is
 *  an arc of it: the whole circle beneath the keys, the run from the back hole
 *  to the front hole, and the run from the front hole round to where it passes
 *  under the back key. */
const BACK_HOLE = '12.681 -0.278'
const FRONT_HOLE = '18.055 5.945'
const UNDER = '14.294 -7.254'
const OPPOSITE = '29.316 -3.781'
const RING_WHOLE = `M${BACK_HOLE}A8.5 8.5 0 1 0 ${OPPOSITE}A8.5 8.5 0 1 0 ${BACK_HOLE}`
const RING_BACK = `M${BACK_HOLE}A8.5 8.5 0 0 0 ${FRONT_HOLE}`
const RING_FRONT = `M${FRONT_HOLE}A8.5 8.5 0 1 0 ${UNDER}`

/** The ring's width, and the width of the gap it leaves round itself where it
 *  crosses a key, in the keys' units. */
const RING = 2.353
const RING_GAP = 4.235

/** The ring's colour is the glyph's; a gap is drawn in the badge's ground. */
const ring = (d: string) => (
  <path d={d} stroke="currentColor" strokeWidth={RING} strokeLinecap="butt" />
)
const cut = (d: string, width: number, round = false) => (
  <path
    d={d}
    className="mc-keys-gap"
    strokeWidth={width}
    strokeLinecap="butt"
    strokeLinejoin={round ? 'round' : 'miter'}
  />
)

/** One key of the pair, with a gap of `edge` units round it that cuts whatever
 *  runs under. */
const key = (edge: number, transform?: string) => (
  <g transform={transform}>
    {cut(OUTLINE, 2 * edge, true)}
    {cut(HOLE, 1.882)}
    <path
      d={OUTLINE + RAIL + HOLE}
      fill="currentColor"
      fillRule="evenodd"
      stroke="none"
    />
  </g>
)

/** A piece of ring that starts in a hole and runs over a key: a round end in
 *  a round gap, so the ring turns down into the hole with no corner. */
const over = (hole: string, d: string, clip: string) => {
  const [cx, cy] = hole.split(' ')
  return (
    <g clipPath={`url(#${clip})`}>
      <circle
        cx={cx}
        cy={cy}
        r="2.118"
        className="mc-keys-ground"
        stroke="none"
      />
      {cut(d, RING_GAP)}
      <circle cx={cx} cy={cy} r="1.176" fill="currentColor" stroke="none" />
      {ring(d)}
    </g>
  )
}

/** Two keys on one ring: a signature by an organization. Each key is
 *  `KeyIcon` at 85%, the back one turned a little and set up and to the left.
 *  The bold ring threads both holes and runs off to the upper right, cut by a
 *  circle of 14.3 units about the icon's centre, so that a badge's rim leaves
 *  it a thin gap. It is drawn for a badge and for the protection mark: the gaps
 *  take `--mc-badge-ground`, which a badge sets to its background and which
 *  falls back to the page's ground, and the glyph overflows its box to that
 *  circle. */
export const KeysIcon = icon(
  'KeysIcon',
  'drawn here',
  (id) => [
    <g
      key="keys"
      transform="translate(12 12) scale(0.85) translate(-9.568 -7.59)"
    >
      <clipPath id={id}>
        <circle cx="9.568" cy="7.59" r="16.824" />
      </clipPath>
      <g clipPath={`url(#${id})`}>{ring(RING_WHOLE)}</g>
      {key(0.941, 'translate(-5.374 -6.223) rotate(10 18.055 5.945)')}
      {over(BACK_HOLE, RING_BACK, id)}
      {key(1.765)}
      {over(FRONT_HOLE, RING_FRONT, id)}
    </g>,
  ],
  'mc-keys',
)
