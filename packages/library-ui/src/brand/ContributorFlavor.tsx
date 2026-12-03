import { CODE_PATH } from './AudienceIcon.js'
import { cn } from '../foundations/cn.js'

/** Which kind of work someone contributes; `both` merges the two chips. */
export type ContributorFlavor = 'engineering' | 'quantitative' | 'both'

const FLAVORS = {
  engineering: {
    label: 'Engineering',
    glyph: (
      <svg
        viewBox="0 0 24 24"
        className="mc-flavor-glyph"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={CODE_PATH} />
      </svg>
    ),
  },
  quantitative: {
    label: 'Quantitative science',
    // σ²: variance, not summation. Text, so it takes the page's face.
    glyph: <span className="mc-flavor-sigma">σ²</span>,
  },
} as const

export function FlavorChip({ flavor }: { flavor: ContributorFlavor }) {
  if (flavor === 'both') {
    const { engineering, quantitative } = FLAVORS
    return (
      <span
        role="img"
        aria-label={`${engineering.label} and ${quantitative.label}`}
        className="mc-flavor-pair"
      >
        <span className="mc-flavor mc-flavor-engineering">
          {engineering.glyph}
        </span>
        <span className="mc-flavor mc-flavor-quantitative">
          {quantitative.glyph}
        </span>
      </span>
    )
  }
  const { label, glyph } = FLAVORS[flavor]
  return (
    <span
      role="img"
      aria-label={label}
      className={cn('mc-flavor', `mc-flavor-${flavor}`)}
    >
      {glyph}
    </span>
  )
}

/** What each flavor chip means, shown once where a roster is introduced. */
export function ContributorFlavorKey({ className }: { className?: string }) {
  const entries: [ContributorFlavor, string][] = [
    ['engineering', FLAVORS.engineering.label],
    ['quantitative', FLAVORS.quantitative.label],
    ['both', 'Both'],
  ]
  return (
    <ul
      role="list"
      aria-label="Contributor flavors"
      className={cn('mc-flavor-key', className)}
    >
      {entries.map(([flavor, word]) => (
        <li key={flavor}>
          <span aria-hidden>
            <FlavorChip flavor={flavor} />
          </span>
          {word}
        </li>
      ))}
    </ul>
  )
}
