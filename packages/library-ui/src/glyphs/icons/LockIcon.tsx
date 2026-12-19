import { icon } from './icon.js'

/** A padlock: data that is protected. It says that a record is protected, never
 *  how, which are the key and the chain, and it stays off controls: a press
 *  makes a signature, and the record it makes is the one that is locked. */
export const LockIcon = icon('LockIcon', 'drawn here', [
  <path
    d="M7.3 11.53L7.3 7.35A4.7 4.7 0 0 1 16.7 7.35L16.7 11.53"
    strokeWidth={2.2}
  />,
  <path
    d="M6.46 11.01L17.54 11.01A2.3 2.3 0 0 1 19.84 13.31L19.84 20.2A2.3 2.3 0 0 1 17.54 22.5L6.46 22.5A2.3 2.3 0 0 1 4.16 20.2L4.16 13.31A2.3 2.3 0 0 1 6.46 11.01ZM12 13.93L12 13.93A1.25 1.25 0 0 1 13.25 15.19L13.25 18.32A1.25 1.25 0 0 1 12 19.57L12 19.57A1.25 1.25 0 0 1 10.75 18.32L10.75 15.19A1.25 1.25 0 0 1 12 13.93Z"
    fill="currentColor"
    fillRule="evenodd"
    stroke="none"
  />,
])
