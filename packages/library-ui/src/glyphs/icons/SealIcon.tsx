import { icon } from './icon.js'

/** The 12-point serrated star of the foil, 10.6 units to a point and 8.7 to a
 *  notch, then the check cut through it: the check's stroke (8 12.3 to 10.8 15
 *  to 16 9.5, 2.2 wide, round ends and joins) written out as a closed outline,
 *  so that an even-odd fill leaves a true hole and the ground shows through. */
const SEAL =
  'M12 1.4L14.25 3.6L17.3 2.82L18.15 5.85L21.18 6.7L20.4 9.75L22.6 12L20.4 14.25L21.18 17.3L18.15 18.15L17.3 21.18L14.25 20.4L12 22.6L9.75 20.4L6.7 21.18L5.85 18.15L2.82 17.3L3.6 14.25L1.4 12L3.6 9.75L2.82 6.7L5.85 5.85L6.7 2.82L9.75 3.6Z'
const CHECK =
  'M8.76 11.51L10.76 13.44L15.2 8.74A1.1 1.1 0 0 1 16.8 10.26L11.6 15.76A1.1 1.1 0 0 1 10.04 15.79L7.24 13.09A1.1 1.1 0 0 1 8.76 11.51Z'

/** The organization's foil seal on a finished record: a serrated certificate
 *  seal with a check stamped through it. */
export const SealIcon = icon('SealIcon', 'drawn here', [
  <path
    d={SEAL + CHECK}
    className="mc-seal-glyph"
    fill="currentColor"
    fillRule="evenodd"
    stroke="none"
  />,
])
