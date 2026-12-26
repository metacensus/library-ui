import type { HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'
import { LockIcon } from '../glyphs/icons/LockIcon.js'
import { ICONS, type ButtonBadge } from '../input/ButtonBadges.js'

/** One protection a saved record has, in the words `Button`'s `badges` use for
 *  what a press makes: a signature of the member's own, a signature by an
 *  organization, the organization's seal, or a place in the hash chain. */
export type Protection = ButtonBadge

type ProtectionMarkProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'role' | 'aria-label' | 'aria-labelledby'
> & {
  /** What protects the record: a kind repeats for each signature or place in
   *  the chain. Empty draws nothing. */
  protections: readonly Protection[]
  /** Who made the one user signature, when the record's title is someone
   *  else's, as in an admission; it replaces "its author" in the text
   *  alternative and is ignored for none or several. */
  signer?: string
  /** The seal was taken over one uploaded file, not a run's records: an
   *  `'org-seal'` then reads "sealed by the organization when uploaded". It
   *  is ignored for several seals, which are counted. */
  upload?: boolean
}

const count = (list: readonly Protection[], kind: Protection) =>
  list.filter((b) => b === kind).length

const times = (n: number) => (n === 1 ? '' : n === 2 ? ' twice' : ` ${n} times`)

/** Each protection in the past tense, for a record already saved. Signatures
 *  that repeat may be by different people, so they are counted, not
 *  attributed. */
function describe(
  protections: readonly Protection[],
  signer?: string,
  upload?: boolean,
) {
  const user = count(protections, 'user-signature')
  const org = count(protections, 'org-signature')
  const seal = count(protections, 'org-seal')
  const chain = count(protections, 'hash-chain')
  return `Protected: ${[
    user === 1 && `signed by ${signer || 'its author'}`,
    user > 1 && `${user} user signatures`,
    org === 1 && 'signed by an organization',
    org > 1 && `${org} organization signatures`,
    seal === 1 &&
      `sealed by the organization when ${upload ? 'uploaded' : 'the run finished'}`,
    seal > 1 && `${seal} organization seals`,
    chain > 0 && `recorded${times(chain)} in the hash chain`,
  ]
    .filter(Boolean)
    .join(', ')}`
}

/** A saved record's protection as one mark: a lock beside the round, stacked
 *  badges a signing `Button` shows, one for each user signature (a key), each
 *  organization's signature (two keys on a ring), each organization seal (a
 *  scroll tied with a hanging rosette) and each place in the hash chain (a chain). The
 *  lock says the data is protected; the badges say how. It only displays, and
 *  names each protection for assistive tech, "Protected: signed by its author,
 *  signed by an organization, sealed by the organization when the run
 *  finished, recorded in the hash chain", from `protections` alone; `signer`
 *  names the one user signature, and `upload` says the one seal is over an
 *  uploaded file. Words such as a signer's name go beside it, not inside.
 *  Inside a link or button, put it after the words, so its text does not come
 *  first in the name. */
export function ProtectionMark({
  protections,
  signer,
  upload,
  className,
  ...props
}: ProtectionMarkProps) {
  if (protections.length === 0) return null
  return (
    <span
      role="img"
      aria-label={describe(protections, signer, upload)}
      className={cn('mc-protection-mark', className)}
      {...props}
    >
      <LockIcon />
      <span className="mc-badge-strip">
        {protections.map((kind, i) => {
          const Icon = ICONS[kind]
          return (
            <span key={i} className="mc-badge" data-badge={kind}>
              <Icon />
            </span>
          )
        })}
      </span>
    </span>
  )
}
