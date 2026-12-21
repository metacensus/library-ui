import { icon } from './icon.js'

export const KEY_OUTLINE =
  'M10.99 9.4A5.92 5.92 0 1 1 14.6 13.01L12.84 14.77L10.71 14.45L11.04 16.57L8.91 16.25L9.23 18.38L7.11 18.05L7.43 20.18L5.11 22.5L1.89 22.11L1.5 18.89Z'
const RAIL = 'M10.902 10.902L3.407 18.397L3.195 19.882L11.539 11.539Z'
export const KEY_HOLE =
  'M16.83 7.17A1.73 1.73 0 1 0 19.28 4.72A1.73 1.73 0 1 0 16.83 7.17Z'

/** The classic key at 45°: a solid bow and a toothed shaft with a rail cut
 *  along the blade, as a signature's badge draws it. */
export const KeyIcon = icon('KeyIcon', 'drawn here', [
  <path
    d={KEY_OUTLINE + RAIL + KEY_HOLE}
    fill="currentColor"
    fillRule="evenodd"
    stroke="none"
  />,
])
