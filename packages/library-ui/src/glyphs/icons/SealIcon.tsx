import { cn } from '../../ground/cn.js'
import type { IconProps } from './icon.js'

/** The sheet seen at a slant, its rolled end on the right, and the near curl. */
const SHEET =
  'M19.99 11.41L7.27 3.46L6.93 3.28L6.55 3.17L6.15 3.13L5.73 3.15L5.29 3.24L4.86 3.4L4.42 3.61L4 3.89L3.59 4.21L3.21 4.59L2.86 5.01L2.55 5.46L2.28 5.94L2.06 6.44L1.88 6.94L1.77 7.45L1.71 7.95L1.7 8.44L1.75 8.9L1.86 9.33L2.03 9.72L2.24 10.06L2.51 10.35L2.81 10.59L15.53 18.54'
const CURL =
  'M19.99 11.41L20.2 11.56L20.39 11.74L20.56 11.94L20.71 12.16L20.84 12.4L20.94 12.67L21.02 12.95L21.07 13.25L21.1 13.56L21.11 13.88L21.08 14.21L21.04 14.54L20.96 14.88L20.87 15.22L20.75 15.56L20.6 15.89L20.44 16.22L20.26 16.54L20.05 16.84L19.83 17.13L19.59 17.41L19.34 17.66L19.08 17.9L18.81 18.11L18.53 18.3L18.24 18.46L17.95 18.6L17.66 18.71L17.36 18.79L17.08 18.84L16.79 18.87L16.52 18.86L16.25 18.82L16 18.76L15.76 18.66L15.53 18.54L15.32 18.39L15.13 18.21L14.96 18.01L14.81 17.79L14.68 17.55L14.58 17.28L14.5 17L14.45 16.7L14.42 16.39L14.41 16.07L14.44 15.74L14.48 15.41L14.56 15.07L14.65 14.73L14.77 14.39L14.92 14.06L15.08 13.73L15.26 13.41L15.47 13.11L15.69 12.82L15.93 12.54L16.18 12.29L16.44 12.05L16.71 11.84L16.99 11.65L17.28 11.49L17.57 11.35L17.86 11.24L18.16 11.16L18.44 11.11L18.73 11.08L19 11.09L19.27 11.13L19.52 11.19L19.76 11.29L19.99 11.41L20.18 11.59L20.34 11.8L20.48 12.02L20.59 12.27L20.69 12.53L20.75 12.8L20.8 13.09L20.81 13.38L20.81 13.68L20.78 13.99L20.73 14.29L20.65 14.59L20.56 14.89L20.44 15.19L20.31 15.47L20.16 15.75L20 16.01L19.82 16.26L19.63 16.5L19.43 16.71L19.22 16.91L19 17.09L18.78 17.24L18.56 17.38L18.34 17.49L18.12 17.58L17.9 17.65L17.68 17.69L17.48 17.71L17.28 17.71L17.08 17.69L16.9 17.65L16.74 17.59L16.58 17.51L16.44 17.41L16.31 17.29L16.2 17.16L16.1 17.02L16.02 16.86L15.96 16.7L15.91 16.52L15.88 16.34L15.86 16.15L15.86 15.96L15.88 15.77L15.91 15.58L15.96 15.39L16.01 15.2L16.08 15.02L16.16 14.85L16.25 14.68L16.35 14.52L16.46 14.37L16.57 14.23L16.69 14.11L16.82 13.99L16.94 13.89L17.07 13.8L17.2 13.73L17.32 13.67L17.45 13.62L17.57 13.59L17.69 13.57L17.8 13.56L17.91 13.57L18 13.59L18.1 13.62L18.18 13.66L18.26 13.71L18.32 13.77L18.38 13.83L18.43 13.91'
/** The rolled end's opening. */
const MOUTH =
  'M13.8 7.54L13.46 7.37L13.08 7.26L12.68 7.21L12.25 7.24L11.82 7.32L11.38 7.48L10.95 7.69L10.52 7.97L10.12 8.3L9.74 8.67L9.39 9.09L9.08 9.54L8.81 10.02L8.58 10.52L8.41 11.03L8.29 11.53L8.23 12.04L8.23 12.52L8.28 12.98L8.39 13.41L8.56 13.8L8.77 14.14L9.03 14.43L9.34 14.67L7.31 13.4L7 13.16L6.74 12.87L6.52 12.53L6.36 12.14L6.25 11.71L6.2 11.25L6.2 10.76L6.26 10.26L6.38 9.75L6.55 9.25L6.77 8.75L7.04 8.27L7.35 7.82L7.7 7.4L8.09 7.02L8.49 6.7L8.91 6.42L9.35 6.21L9.79 6.05L10.22 5.96L10.64 5.94L11.05 5.98L11.42 6.09L11.77 6.27Z'
/** The two tails the rosette hangs on. */
const TAILS =
  'M10.17 14.92L10.87 20.72L9.81 19.84L8.98 20.95L8.28 15.15ZM8.21 15.37L6.21 20.57L5.69 19.3L4.44 19.89L6.44 14.69Z'
/** The rosette: a 12-point star. */
const ROSETTE =
  'M8.33 11.23L7.68 12.03L6.68 11.77L6.63 12.8L5.66 13.17L6.23 14.03L5.66 14.9L6.63 15.27L6.68 16.3L7.68 16.03L8.33 16.83L8.98 16.03L9.97 16.3L10.03 15.27L10.99 14.9L10.43 14.03L10.99 13.17L10.03 12.8L9.97 11.77L8.98 12.03Z'

/** The organization's seal on a finished record: a scroll tied with a wide
 *  band, a rosette hanging from the band on two tails. The tails and rosette
 *  cut a gap in the ground colour where they cross the roll. */
export function SealIcon({ label, className, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true })}
      className={cn('mc-icon', 'mc-seal', className)}
    >
      <g className="mc-seal-glyph">
        <path d={SHEET} />
        <path d={CURL} />
        <path d={MOUTH} fill="currentColor" stroke="none" />
      </g>
      <path d={TAILS} className="mc-seal-gap" strokeWidth={2.2} />
      <circle
        cx="8.33"
        cy="14.03"
        r="3.9"
        className="mc-seal-ground"
        stroke="none"
      />
      <path d={TAILS} fill="currentColor" stroke="none" />
      <path d={ROSETTE} fill="currentColor" stroke="none" />
    </svg>
  )
}
SealIcon.displayName = 'SealIcon'
SealIcon.source = 'drawn here'
