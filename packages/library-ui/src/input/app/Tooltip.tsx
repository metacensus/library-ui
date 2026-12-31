import {
  cloneElement,
  useCallback,
  useEffect,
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
import {
  Focusable,
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from 'react-aria-components/Tooltip'
import { HOVER_DELAY, OFFSET } from './panel.js'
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
 *  heard once, from `aria-label`: the trigger is described by nothing of the
 *  tooltip's, and the words shown are hidden from assistive technology.
 *  Inside a modal dialog it paints above it. */
export function Tooltip({ label, shortcut, children }: TooltipProps) {
  return (
    <Tip shown={label} label={label} shortcut={shortcut}>
      {children}
    </Tip>
  )
}

type TipProps = Omit<TooltipProps, 'label'> & {
  shown: ReactNode
  label?: string
}

/** `Tooltip` showing `shown`, which is any node and hidden from assistive
 *  technology, over a child named by `label`, the trigger's plain-string
 *  accessible name. Without `label` the caller names the child, pointing its
 *  own `aria-labelledby` at plain words; `Tip` does not set it. */
export function Tip(props: TipProps) {
  return <TipTrigger {...props} />
}

/** `Tip`, showing nothing while `off`, so a child that needs it only at
 *  some widths keeps one element at every width. */
export function TipTrigger({
  shown,
  label,
  shortcut,
  children,
  off,
}: TipProps & { off?: boolean }) {
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('tooltip')
  // `isDisabled` refuses an open, and does not close one already open.
  const { isOpen, onOpenChange: setOpen } = overlay
  useEffect(() => {
    if (off && isOpen) setOpen(false)
  }, [off, isOpen, setOpen])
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
  // Why the tooltip opened. React Aria opens it from the trigger's `onFocus`
  // within that event, and from its hover timer outside any event, so an open
  // that lands from the event's capture phase to the end of its bubble phase
  // came from focus.
  const focusing = useRef(false)
  const byFocus = useRef(false)
  const onOpenChange = useCallback(
    (next: boolean) => {
      if (next) byFocus.current = focusing.current
      overlay.onOpenChange(next)
    },
    [overlay.onOpenChange],
  )
  const [epoch, setEpoch] = useState(0)
  // Set while a tooltip that focus opened is on the page: it lets the pointer
  // through to the control under it. A tooltip the pointer opened takes
  // pointer events, whatever holds focus. A press that blurs the trigger must
  // not hand its click to the tooltip still exiting.
  const [focused, setFocused] = useState(false)
  const mounted = useCallback(
    (el: HTMLElement | null) => {
      raise(el)
      setFocused(!!el && byFocus.current)
      if (el && !open.current) setEpoch((n) => n + 1)
    },
    [raise],
  )
  const child = children as ReactElement<
    HTMLAttributes<Element> & { ref?: Ref<Element> },
    string
  >
  return (
    <TooltipTrigger
      delay={HOVER_DELAY}
      isDisabled={off}
      isOpen={overlay.isOpen}
      onOpenChange={onOpenChange}
    >
      <Focusable>
        {
          cloneElement(child, {
            ...(label && { 'aria-label': label }),
            'aria-describedby': child.props['aria-describedby'] ?? '',
            ...(shortcut && { 'aria-keyshortcuts': shortcut }),
            // A `Pressable` child wraps the keydown handler `Focusable` hands
            // it and stops the event unless told to continue; a key the
            // control does not press with reaches its ancestors.
            onFocusCapture: (e: FocusEvent<Element>) => {
              focusing.current = true
              child.props.onFocusCapture?.(e)
            },
            // React's capture and bubble listeners are separate native ones,
            // and a real key lets a microtask run between them, so the flag
            // clears from the bubble phase, after React Aria's own `onFocus`.
            onFocus: (e: FocusEvent<Element>) => {
              queueMicrotask(() => (focusing.current = false))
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
