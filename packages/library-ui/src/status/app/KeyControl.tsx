import { useId, type CSSProperties, type ReactNode } from 'react'
import { Popover } from 'react-aria-components/Popover'
import { Pressable } from 'react-aria-components/Pressable'
import { PreviewTrigger } from 'react-aria-components/PreviewTrigger'
import { panel } from '../../input/app/panel.js'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import { KeyIcon } from '../../glyphs/icons/KeyIcon.js'
import { useOverlayState } from '../../ground/app/overlay.js'
import { usePressableStyle } from '../../ground/app/pressable.js'

type KeyControlProps = {
  /** 'ready': signed in, and this device holds the account's passkey.
   *  'unset': signed in, and it does not. */
  state: 'ready' | 'unset'
  /** The public page that explains signing; the explanation ends in a link
   *  to it when given. */
  href?: string
  /** Read only with `href`. */
  linkProps?: LinkProps
  /** The control's words and name in each state. */
  readyLabel?: string
  unsetLabel?: string
  /** The explanation's heading, which names it. */
  title?: string
  linkLabel?: string
  /** Replaces the state's own explanation. */
  children?: ReactNode
  /** On the fixed control, to place it elsewhere. */
  className?: string
  /** On the pill, whose text names the key's state. */
  id?: string
}

const EXPLAINED = {
  ready:
    "You're signed in, and your passkey is set up: a private key for your account, kept by this device or its password manager. A button with a key badge signs what it saves: your device asks for Face ID, Touch ID or your PIN (WebAuthn), and the signature shows the change came from you.",
  unset:
    "You're signed in, but this device has no passkey for your account, so a button with a key badge can't sign here. Use a device where you've set up your passkey.",
}

/** Where a page's passkey signing stands, in a pill fixed at the viewport's
 *  bottom-end corner: the key is set up on this device, or it is not. Hover,
 *  keyboard focus, a press or a long press opens its explanation above it, on
 *  the Popover's surface, as SourceRef's preview opens; Tab moves into it and
 *  Escape closes it. Hovering or focusing a `Button` with a signature in its `badges` lights it,
 *  and hovering or opening it lights every such Button. Render it once,
 *  from the signed-in layout; hydrate it alone. */
export function KeyControl({
  state,
  href,
  linkProps,
  readyLabel = 'Key set up',
  unsetLabel = 'No key on this device',
  title = 'Your passkey',
  linkLabel = 'How signing works',
  children = <p>{EXPLAINED[state]}</p>,
  className,
  id,
}: KeyControlProps) {
  usePressableStyle()
  const overlay = useOverlayState('popover')
  const titleId = useId()
  return (
    <div className={cn('mc-key-control', className)} data-state={state}>
      <PreviewTrigger {...overlay}>
        <Pressable onPress={() => overlay.onOpenChange(true)}>
          <button type="button" id={id} className="mc-key-control-trigger">
            <KeyIcon />
            <span className="mc-key-control-label">
              {state === 'ready' ? readyLabel : unsetLabel}
            </span>
          </button>
        </Pressable>
        <Popover
          {...panel({
            align: 'end',
            surface: true,
            className: 'mc-key-control-panel',
          })}
          placement="top end"
          style={
            { zIndex: undefined, '--trigger-width': '0px' } as CSSProperties
          }
          aria-labelledby={titleId}
        >
          <p id={titleId} className="mc-key-control-title">
            {title}
          </p>
          <div className="mc-key-control-body">{children}</div>
          {href !== undefined && (
            <a {...linkProps} href={href}>
              {linkLabel}
            </a>
          )}
        </Popover>
      </PreviewTrigger>
    </div>
  )
}
