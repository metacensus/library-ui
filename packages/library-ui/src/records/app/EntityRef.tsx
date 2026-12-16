import type { CSSProperties } from 'react'
import { Focusable } from 'react-aria-components/Focusable'
import { Popover } from 'react-aria-components/Popover'
import { PreviewTrigger } from 'react-aria-components/PreviewTrigger'
import { StatusChip } from '../../status/StatusChip.js'
import type { LinkProps } from '../../ground/link.js'
import type { Tone } from '../../ground/tone.js'
import { panel } from '../../input/app/panel.js'
import { useOverlayState } from '../../ground/app/overlay.js'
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
 *  its name. With facts or a status, hover, keyboard focus or a long press
 *  previews them, on the Popover's surface; a tap or Enter follows the link. */
export function EntityRef({
  href,
  kind,
  children,
  facts = [],
  status,
  linkProps,
}: EntityRefProps) {
  usePressableStyle()
  const overlay = useOverlayState('popover')
  const link = (
    <a {...linkProps} href={href}>
      <span className="mc-entity-ref-kind">{`${kind}: `}</span>
      {children}
    </a>
  )
  if (!facts.length && !status) return link
  return (
    <PreviewTrigger {...overlay}>
      <Focusable>{link}</Focusable>
      <Popover
        {...panel({ surface: true, className: 'mc-entity-ref-preview' })}
        style={{ zIndex: undefined, '--trigger-width': '0px' } as CSSProperties}
      >
        <p className="mc-entity-ref-preview-kind">{kind}</p>
        <p className="mc-entity-ref-preview-name">{children}</p>
        {facts.map((fact, i) => (
          <p key={i}>{fact}</p>
        ))}
        {status && <StatusChip tone={status.tone}>{status.label}</StatusChip>}
      </Popover>
    </PreviewTrigger>
  )
}
