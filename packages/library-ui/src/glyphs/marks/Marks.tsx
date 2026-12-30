import { cn } from '../../ground/cn.js'
import {
  ARROW_SEGMENTS,
  ARROW_VIEWBOX,
  BARS,
  BAR_RECTS,
  CAP_RADIUS,
  CEREMONIAL_BARS_OFFSET,
  CEREMONIAL_VIEWBOX,
  DIAMOND,
  LOCKUP_VIEWBOX,
  MARK_VIEWBOX,
  STROKE_WIDTH,
  WORDMARK_VIEWBOX,
  barAt,
} from './geometry.js'
import { LOCKUP_PATHS } from './lockupPaths.js'

// `auto` is solid on a light ground and Soft Lavender on dark.
type Variant = 'auto' | 'solid' | 'reversed'

type MarkProps = {
  variant?: Variant
  className?: string
  title?: string
}

const fillClass = (variant: Variant) => `mc-fill-${variant}`

/** The primary mark: the six bars of the forest plot. */
export function MetaCensusMark({
  variant = 'auto',
  className,
  title = 'MetaCensus',
}: MarkProps) {
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      className={cn('mc-mark', fillClass(variant), className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <Bars />
    </svg>
  )
}

const Bars = () =>
  BAR_RECTS.map((b) => (
    <rect
      key={b.y}
      x={b.x}
      y={b.y}
      width={b.w}
      height={STROKE_WIDTH}
      rx={CAP_RADIUS}
    />
  ))

const Diamond = ({ variant }: { variant: Variant }) => (
  <path
    className={`mc-stroke-${variant}`}
    d={DIAMOND.d}
    transform={DIAMOND.transform}
    fill="none"
    strokeWidth={DIAMOND.strokeWidth}
  />
)

/** The ceremonial mark: the bars inside the pooled-effect diamond, one flat
 *  colour. For contexts that want gravitas; MetaCensusMark stays the default. */
export function MetaCensusCeremonialMark({
  variant = 'auto',
  className,
  title = 'MetaCensus',
}: MarkProps) {
  return (
    <svg
      viewBox={CEREMONIAL_VIEWBOX}
      className={cn('mc-ceremonial', fillClass(variant), className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      <Diamond variant={variant} />
      <g
        transform={`translate(${CEREMONIAL_BARS_OFFSET.x} ${CEREMONIAL_BARS_OFFSET.y})`}
      >
        <Bars />
      </g>
    </svg>
  )
}

/** The background element: the ceremonial mark's diamond outline alone, an
 *  ambient texture. Decorative unless given a `title`. Draw it oversized,
 *  about a third off the canvas, at 4–10% opacity. */
export function MetaCensusDiamond({
  variant = 'auto',
  className,
  title,
}: MarkProps) {
  return (
    <svg
      viewBox={CEREMONIAL_VIEWBOX}
      className={cn('mc-diamond', className)}
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      <Diamond variant={variant} />
    </svg>
  )
}

/** The mark and wordmark, outlined. */
export function MetaCensusLockup({
  variant = 'auto',
  className,
  title = 'MetaCensus',
}: MarkProps) {
  return (
    <svg
      viewBox={LOCKUP_VIEWBOX}
      className={cn('mc-lockup', fillClass(variant), className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {LOCKUP_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/** The wordmark alone: the lockup's letters, outlined, without the bars. */
export function MetaCensusWordmark({
  variant = 'auto',
  className,
  title = 'MetaCensus',
}: MarkProps) {
  return (
    <svg
      viewBox={WORDMARK_VIEWBOX}
      className={cn('mc-wordmark', fillClass(variant), className)}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>
      {LOCKUP_PATHS.slice(BAR_RECTS.length).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}

/** The arrow. Decorative unless given a `title`. It may be rotated to follow
 *  reading direction; nothing else of the brand may. */
export function MetaCensusArrow({
  variant = 'auto',
  className,
  title,
}: MarkProps) {
  return (
    <svg
      viewBox={ARROW_VIEWBOX}
      className={cn('mc-arrow', `mc-stroke-${variant}`, className)}
      role={title ? 'img' : 'presentation'}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
    >
      {title && <title>{title}</title>}
      {ARROW_SEGMENTS.map((s) => (
        <line key={s.y1} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />
      ))}
    </svg>
  )
}

/** The mark drawn between itself and the arrow: a pure function of `progress`,
 *  0 the mark and 1 the arrow. It holds no clock; whatever places it owns the
 *  timing. Keep it horizontal in every layout. */
export function LogoArrowMorph({
  progress,
  variant = 'auto',
  className,
  title = 'Evidence becomes consensus',
}: MarkProps & { progress: number }) {
  const p = Math.min(1, Math.max(0, progress))
  return (
    <svg
      viewBox={MARK_VIEWBOX}
      className={cn('mc-mark', `mc-stroke-${variant}`, className)}
      role="img"
      aria-label={title}
      fill="none"
      strokeWidth={STROKE_WIDTH}
      strokeLinecap="round"
    >
      <title>{title}</title>
      {BARS.map((bar, i) => {
        const s = barAt(i, p)
        return <line key={bar.y1} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />
      })}
    </svg>
  )
}
