import type { HTMLAttributes } from 'react'
import { cn } from '../ground/cn.js'
import { ChainIcon } from '../glyphs/icons/ChainIcon.js'
import { KeyIcon } from '../glyphs/icons/KeyIcon.js'
import { LockIcon } from '../glyphs/icons/LockIcon.js'
import type { ButtonBadge } from '../input/ButtonBadges.js'

type ProtectionMarkProps = Omit<
  HTMLAttributes<HTMLSpanElement>,
  'children' | 'role' | 'aria-label' | 'aria-labelledby'
> & {
  /** What protects the record, as `Button`'s `badges` say what a press makes: a
   *  kind repeats for each signature or place in the chain. Empty draws nothing. */
  protections: readonly ButtonBadge[]
  /** The text alternative, in place of the one the protections give; use it to
   *  name the signer. */
  label?: string
}

const count = (list: readonly ButtonBadge[], kind: ButtonBadge) =>
  list.filter((b) => b === kind).length

const times = (n: number) => (n === 1 ? '' : n === 2 ? ' twice' : ` ${n} times`)

/** Each protection in the past tense, for a record already saved. */
function describe(protections: readonly ButtonBadge[]) {
  const user = count(protections, 'user-signature')
  const org = count(protections, 'org-signature')
  const chain = count(protections, 'hash-chain')
  return `Protected: ${[
    user > 0 && `signed${times(user)} by its author`,
    org > 0 && `signed${times(org)} by an organization`,
    chain > 0 && `recorded${times(chain)} in the hash chain`,
  ]
    .filter(Boolean)
    .join(', ')}`
}

/** A saved record's protection as one mark: a lock in a lavender pill, holding
 *  a white pill with a key for each signature and a chain where the record is
 *  in the hash chain. The lock says the data is protected; the keys and chain
 *  say how. It only displays, and names each protection for assistive tech;
 *  words such as a signer's name go beside it, not inside. */
export function ProtectionMark({
  protections,
  label,
  className,
  ...props
}: ProtectionMarkProps) {
  if (protections.length === 0) return null
  return (
    <span
      role="img"
      aria-label={label ?? describe(protections)}
      className={cn('mc-protection-mark', className)}
      {...props}
    >
      <LockIcon />
      <span className="mc-protection-mark-how">
        {protections.map((kind, i) =>
          kind === 'hash-chain' ? <ChainIcon key={i} /> : <KeyIcon key={i} />,
        )}
      </span>
    </span>
  )
}
