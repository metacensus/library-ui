import { useId, type ReactNode, type SVGProps } from 'react'
import { cn } from '../ground/cn.js'
import { CONTENT_SYMBOLS, rule } from './ContentGlyphs.js'

/** Who a piece of work is for, in the order a page lists them. */
export const AUDIENCES = [
  'engineers',
  'researchers',
  'regulators',
  'funders',
  'partners',
  'contributors',
] as const

export type Audience = (typeof AUDIENCES)[number]

export const AUDIENCE_LABELS: Record<Audience, string> = {
  engineers: 'Engineers',
  researchers: 'Researchers',
  regulators: 'Regulators and guideline groups',
  funders: 'Funders',
  partners: 'Partners',
  contributors: 'Contributors',
}

export { CODE_PATH } from './ContentGlyphs.js'

/* A person is a solid head and shoulders with a symbol beside the head that
   names the audience; the bare person carries none. `cut` is knocked out of
   the person and the symbol, and `ink` is drawn back over the cut. */
type Drawing = { cut?: ReactNode; ink?: ReactNode; symbol?: ReactNode }

const SHIRT = <path d="M-2.6 3L0 6.8 2.6 3l.5 6.8h-6.2z" />
const TIE = <path d="M-.95 6.1L0 5.1l.95 1-.33 3.7h-1.24z" />

const DRAWINGS: Record<Audience, Drawing> = {
  engineers: { symbol: CONTENT_SYMBOLS.code.symbol },
  researchers: {
    cut: (
      <>
        <path d="M-2.6 1.6l.7 2.1-.9.8.9.8.7 4.5h2.4l.7-4.5.9-.8-.9-.8.7-2.1z" />
        {rule('M-6.1 8.4h2.6', 1.05)}
        {rule('M-5.5 8.4V6.6m.8 1.8V7.2', 0.85)}
      </>
    ),
    symbol: CONTENT_SYMBOLS.research.symbol,
  },
  regulators: {
    cut: SHIRT,
    ink: TIE,
    symbol: CONTENT_SYMBOLS.regulation.symbol,
  },
  funders: {
    cut: (
      <>
        {SHIRT}
        {CONTENT_SYMBOLS.funding.cut}
      </>
    ),
    ink: TIE,
    symbol: CONTENT_SYMBOLS.funding.symbol,
  },
  partners: {
    cut: SHIRT,
    ink: TIE,
    symbol: CONTENT_SYMBOLS.partnership.symbol,
  },
  contributors: {},
}

const BOX = { x: -16.5, y: -12.75, size: 24 }

type AudienceIconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  audience: Audience
}

/** A person marked for one audience and labelled with its name, in the text
 *  colour at 1.5em. */
export function AudienceIcon({
  audience,
  className,
  ...props
}: AudienceIconProps) {
  const id = `mc-audience-${useId().replace(/:/g, '')}`
  const { cut, ink, symbol } = DRAWINGS[audience]
  const label = AUDIENCE_LABELS[audience]
  const box = { x: BOX.x, y: BOX.y, width: BOX.size, height: BOX.size }
  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      className={cn('mc-audience-icon', className)}
      role="img"
      aria-label={label}
      fill="currentColor"
      {...props}
    >
      <title>{label}</title>
      <mask id={id} maskUnits="userSpaceOnUse" {...box}>
        <rect {...box} fill="white" />
        <g fill="black" color="black">
          {cut}
        </g>
      </mask>
      <g mask={`url(#${id})`}>
        <path d="M-7.4 9.8c0-10.15 14.8-10.15 14.8 0z" />
        <circle cx={0} cy={-3.2} r={4} />
        {symbol}
      </g>
      {ink}
    </svg>
  )
}
