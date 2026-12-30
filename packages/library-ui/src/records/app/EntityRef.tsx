import { StatusChip } from '../../status/StatusChip.js'
import type { LinkProps } from '../../ground/link.js'
import type { Tone } from '../../ground/tone.js'
import { Preview } from '../../containers/app/Preview.js'
import { usePressableStyle } from '../../ground/app/pressable.js'

type EntityRefProps = {
  href: string
  /** Said in words: before the name in the link's name, and atop the preview. */
  kind: string
  /** The thing's name, the link's text. */
  children: string
  /** The preview's lines. With no facts and no status there is no preview. */
  facts?: string[]
  status?: { tone: Tone; label: string }
  linkProps?: LinkProps
}

/** An inline link to a thing the app has a page for, named by its kind and
 *  its name. With facts or a status, a `Preview` of them; a tap or Enter
 *  follows the link. */
export function EntityRef({
  href,
  kind,
  children,
  facts = [],
  status,
  linkProps,
}: EntityRefProps) {
  usePressableStyle()
  const link = (
    <a {...linkProps} href={href} className="mc-entity-ref">
      <span className="mc-entity-ref-kind">{`${kind}: `}</span>
      {children}
    </a>
  )
  if (!facts.length && !status) return link
  return (
    <Preview
      className="mc-entity-ref-preview"
      details={
        <>
          <p className="mc-entity-ref-preview-kind">{kind}</p>
          <p className="mc-entity-ref-preview-name">{children}</p>
          {facts.map((fact, i) => (
            <p key={i}>{fact}</p>
          ))}
          {status && <StatusChip tone={status.tone}>{status.label}</StatusChip>}
        </>
      }
    >
      {link}
    </Preview>
  )
}
