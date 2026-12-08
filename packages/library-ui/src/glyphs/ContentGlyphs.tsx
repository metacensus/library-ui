import { useId, type ReactNode } from 'react'
import { icon } from './icons/icon.js'

/** `</>` on a 24-unit square, as strokes: the engineering flavor's glyph and
 *  the engineers' symbol. Lucide's `code-xml`, under the ISC license in
 *  LICENSES/ISC.txt. */
export const CODE_PATH = 'M18 16l4-4-4-4M6 8l-4 4 4 4M14.5 4l-5 16'

export const rule = (d: string, width: number) => (
  <path
    d={d}
    fill="none"
    stroke="currentColor"
    strokeWidth={width}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
)

/** Each content type's symbol as AudienceIcon draws it beside the head, in its
 *  coordinates; `cut` is knocked out of it, and `dy` is 5 less the symbol's
 *  vertical centre, which the glyph's transform puts at 12. */
export const CONTENT_SYMBOLS: Record<
  'code' | 'research' | 'regulation' | 'funding' | 'partnership',
  { symbol: ReactNode; cut?: ReactNode; dy: number }
> = {
  code: {
    symbol: (
      <g transform="translate(-16.2 -11.6) scale(.35)">
        {rule(CODE_PATH, 3.7)}
      </g>
    ),
    dy: 12.4,
  },
  research: {
    symbol: (
      <>
        {rule('M-12.8-11.3v4.1L-15-3.5h6l-2.2-3.7v-4.1', 1.3)}
        {rule('M-13.3-11.3h2.6', 1.3)}
      </>
    ),
    dy: 12.4,
  },
  regulation: {
    symbol: (
      <>
        <path d="M-12-11.2l4 2.7q.4.4-.2.7h-7.6q-.6-.3-.2-.7z" />
        {rule('M-14.4-7.5v3m2.4-3v3m2.4-3v3', 1.3)}
        {rule('M-15.4-3.9h6.8', 1.6)}
      </>
    ),
    dy: 12.15,
  },
  funding: {
    symbol: <rect x={-16.4} y={-9.7} width={8.8} height={5.6} rx={0.8} />,
    cut: <circle cx={-12} cy={-6.9} r={1.4} />,
    dy: 11.9,
  },
  partnership: {
    symbol: (
      <>
        {rule('M-13.6-9.6v-1.5h3.2v1.5', 1.3)}
        <rect x={-16.1} y={-9.6} width={8.2} height={5.9} rx={0.8} />
      </>
    ),
    dy: 12.7,
  },
}

type Content = keyof typeof CONTENT_SYMBOLS

/* One scale takes the symbol's 10 units of width to the icon box's 24, so
   every glyph has the same weight. */
function Placed({ of }: { of: Content }) {
  const id = `mc-glyph-${useId().replace(/:/g, '')}`
  const { symbol, cut, dy } = CONTENT_SYMBOLS[of]
  return (
    <g
      transform={`scale(2.4) translate(17 ${dy})`}
      fill="currentColor"
      stroke="none"
    >
      {cut ? (
        <>
          <mask id={id}>
            <g fill="white" color="white">
              {symbol}
            </g>
            <g fill="black" color="black">
              {cut}
            </g>
          </mask>
          <g mask={`url(#${id})`}>{symbol}</g>
        </>
      ) : (
        symbol
      )}
    </g>
  )
}

/* Filled pictograms, not strokes: named `Glyph`, so the icon contract's tests
   leave them be. */
export const CodeGlyph = icon('CodeGlyph', 'Lucide code-xml', [
  <Placed of="code" />,
])
export const ResearchGlyph = icon('ResearchGlyph', 'drawn here', [
  <Placed of="research" />,
])
export const RegulationGlyph = icon('RegulationGlyph', 'drawn here', [
  <Placed of="regulation" />,
])
export const FundingGlyph = icon('FundingGlyph', 'drawn here', [
  <Placed of="funding" />,
])
export const PartnershipGlyph = icon('PartnershipGlyph', 'drawn here', [
  <Placed of="partnership" />,
])
