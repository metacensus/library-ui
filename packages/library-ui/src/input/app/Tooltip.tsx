import {
  cloneElement,
  useCallback,
  useInsertionEffect,
  useRef,
  useState,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { useFocusVisible } from 'react-aria'
import {
  Focusable,
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from 'react-aria-components/Tooltip'
import { OFFSET } from './panel.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlayState } from '../../ground/app/overlay.js'

type TooltipProps = {
  label: string
  /** The keys that press the control, as `aria-keyshortcuts` writes them,
   *  "Control+K": drawn after the name, and set on the trigger. */
  shortcut?: string
  /** One focusable element showing only an icon. */
  children: ReactElement
}

/** Names an icon-only control by `label`, and shows the name above it 400 ms
 *  after the pointer rests on it and at once on keyboard focus, growing from
 *  it; moving along a row of them, each next one shows at once. The name is
 *  heard once, from `aria-label`: the trigger is described by nothing, and the
 *  words shown are hidden from assistive technology. Inside a modal dialog it
 *  paints above it. */
export function Tooltip({ label, shortcut, children }: TooltipProps) {
  return (
    <Tip shown={label} label={label} shortcut={shortcut}>
      {children}
    </Tip>
  )
}

/** `Tooltip` showing `shown`, for a child named by `label` or, without it,
 *  by its own `aria-labelledby` over the same words. */
export function Tip({
  shown,
  label,
  shortcut,
  children,
}: Omit<TooltipProps, 'label'> & { shown: ReactNode; label?: string }) {
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('tooltip')
  // React Aria waits for an exit it skipped, a tooltip closed instantly as
  // another opened, and shows that tooltip again, hidden, when a later close
  // no longer skips it, with nothing left to end it. A tooltip that mounts
  // while closed is that one, and a new `key` drops it.
  // The flag follows the committed state: an insertion effect runs before the
  // commit's refs attach, and a render React throws away never reaches it.
  const open = useRef(false)
  useInsertionEffect(() => {
    open.current = overlay.isOpen
  })
  const trigger = useRef<Element | null>(null)
  // React Aria's own modality decides whether focus shows a tooltip, so it
  // decides the mark too.
  const { isFocusVisible } = useFocusVisible()
  const visible = useRef(false)
  useInsertionEffect(() => {
    visible.current = isFocusVisible
  })
  const byFocus = useCallback(
    () => visible.current && document.activeElement === trigger.current,
    [],
  )
  const [epoch, setEpoch] = useState(0)
  // Set while the trigger shows its focus ring, read again as a tooltip mounts
  // and cleared as it leaves the page: React Aria decides on its own whether
  // focus shows a tooltip, so a tooltip shown by the pointer is never marked by
  // a focus that showed none. A press that blurs the trigger must not hand its
  // click to the tooltip still exiting.
  const [focused, setFocused] = useState(false)
  const mounted = useCallback(
    (el: HTMLElement | null) => {
      raise(el)
      setFocused(!!el && byFocus())
      if (el && !open.current) setEpoch((n) => n + 1)
    },
    [raise, byFocus],
  )
  const child = children as ReactElement<
    HTMLAttributes<Element> & { ref?: Ref<Element> },
    string
  >
  return (
    <TooltipTrigger delay={400} {...overlay}>
      <Focusable>
        {
          cloneElement(child, {
            ...(label && { 'aria-label': label }),
            'aria-describedby': '',
            ...(shortcut && { 'aria-keyshortcuts': shortcut }),
            // A `Pressable` child wraps the keydown handler `Focusable` hands
            // it and stops the event unless told to continue; a key the
            // control does not press with reaches its ancestors.
            onFocus: (e: FocusEvent<Element>) => {
              if (byFocus()) setFocused(true)
              child.props.onFocus?.(e)
            },
            onKeyDown: (e: KeyboardEvent<Element>) => {
              ;(
                e as { continuePropagation?: () => void }
              ).continuePropagation?.()
              child.props.onKeyDown?.(e)
            },
            ref: (el: Element | null) => {
              locate(el)
              trigger.current = el
              const own = child.props.ref
              if (typeof own === 'function') own(el)
              else if (own) own.current = el
            },
          }) as typeof child
        }
      </Focusable>
      {layer}
      <AriaTooltip
        key={epoch}
        ref={mounted}
        className="mc-tooltip mc-grow"
        style={{ zIndex: undefined }}
        UNSTABLE_portalContainer={portal}
        offset={OFFSET}
        render={(props) => (
          <div
            {...props}
            aria-hidden="true"
            data-shown-by-focus={focused || undefined}
          />
        )}
      >
        {shown}
        {shortcut && <kbd className="mc-tooltip-shortcut">{shortcut}</kbd>}
      </AriaTooltip>
    </TooltipTrigger>
  )
}
