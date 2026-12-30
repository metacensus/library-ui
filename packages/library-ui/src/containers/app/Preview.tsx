import {
  cloneElement,
  useCallback,
  useMemo,
  useRef,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { usePreviewTrigger } from 'react-aria/usePreviewTrigger'
import {
  OverlayTriggerStateContext,
  type OverlayTriggerState,
} from 'react-aria-components/Dialog'
import { Popover, PopoverContext } from 'react-aria-components/Popover'
import { Provider } from 'react-aria-components/slots'
import { useTooltipTriggerState } from 'react-stately/useTooltipTriggerState'
import { cn } from '../../ground/cn.js'
import { HOVER_DELAY, panel as surface } from '../../input/app/panel.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlayState } from '../../ground/app/overlay.js'
import { usePressableStyle } from '../../ground/app/pressable.js'

type PreviewProps = {
  /** What the preview shows. While it is open it describes the trigger. */
  details: ReactNode
  /** One focusable element with an interactive role that takes a ref: the
   *  trigger. */
  children: ReactElement
  /** On the panel, to lay out the details. */
  className?: string
}

type Own = HTMLAttributes<Element> & { ref?: Ref<Element> }

const setRef = (ref: Ref<Element> | undefined, el: Element | null) => {
  if (typeof ref === 'function') ref(el)
  else if (ref) ref.current = el
}

/** The child, given what the preview injects. Its own handlers run beside
 *  theirs, its own props otherwise stand, and its description is joined to the
 *  preview's, which a plain prop would replace. */
function Trigger({ child, ...injected }: Own & { child: ReactElement<Own> }) {
  const own = child.props as Record<string, unknown>
  const given = injected as Record<string, unknown>
  const props: Record<string, unknown> = { ...given }
  for (const key of Object.keys(given)) {
    const mine = own[key]
    const theirs = given[key]
    if (key === 'ref' || mine === undefined) continue
    if (key === 'aria-describedby')
      props[key] = [mine, theirs].filter(Boolean).join(' ')
    else if (typeof mine === 'function' && typeof theirs === 'function')
      props[key] = (...args: unknown[]) => {
        mine(...args)
        theirs(...args)
      }
    else if (key === 'style')
      props[key] = { ...(theirs as object), ...(mine as object) }
    else props[key] = mine
  }
  // React Aria's press, which the preview holds for a long press, stops the
  // browser clicking a button on Enter or Space and clicks only what it was
  // given: the child's own click is called as the key comes up, with a click
  // event as React Aria makes one.
  const click = own.onClick
  if (typeof click === 'function') {
    const up = props.onKeyUp ?? own.onKeyUp
    props.onKeyUp = (e: KeyboardEvent<Element>) => {
      const pressed = e.defaultPrevented && (e.key === 'Enter' || e.key === ' ')
      if (typeof up === 'function') up(e)
      if (!pressed) return
      const { currentTarget: target, shiftKey, ctrlKey, metaKey, altKey } = e
      const event = new MouseEvent('click', {
        bubbles: true,
        shiftKey,
        ctrlKey,
        metaKey,
        altKey,
      })
      Object.defineProperty(event, 'target', { value: target })
      Object.defineProperty(event, 'currentTarget', { value: target })
      click(event)
    }
  }
  return cloneElement(child, {
    ...props,
    ref: (el: Element | null) => {
      setRef(injected.ref, el)
      setRef((child.props as Own).ref, el)
    },
  } as Own)
}

/** The preview's wiring, for a trigger `Preview` cannot wrap: a collection's
 *  item, which React Aria renders apart from where it is written. */
export function usePreview(
  details: ReactNode,
  className?: string,
): {
  /** For the trigger: its ref, React Aria's handlers and style, and
   *  `aria-haspopup`, `aria-expanded` and, while open, `aria-controls`. */
  trigger: HTMLAttributes<Element> & { ref: (el: Element | null) => void }
  /** The panel's id while open, to follow the trigger's own description. */
  describes: string | undefined
  /** The panel, under the contexts React Aria's Popover reads; render it
   *  where it mounts for real. */
  panel: ReactNode
  /** `useLayer`'s layer: inside the trigger's modal Dialog, outside the
   *  trigger. */
  layer: ReactNode
} {
  const { locate, raise, portal, layer } = useLayer()
  const state = useTooltipTriggerState({
    ...useOverlayState('popover'),
    delay: HOVER_DELAY,
    closeDelay: 200,
  })
  const triggerRef = useRef<HTMLElement | null>(null)
  const popoverRef = useRef<HTMLElement | null>(null)
  const { triggerProps, popoverProps } = usePreviewTrigger(
    { triggerRef, popoverRef },
    state,
  )
  // React Aria's Popover reads an OverlayTriggerState; this is the one its
  // PreviewTrigger adapts from the tooltip state, which holds the delays.
  const overlay = useMemo<OverlayTriggerState>(
    () => ({
      isOpen: state.isOpen,
      open: () => state.open(),
      close: () => state.close(),
      setOpen: (open: boolean) => (open ? state.open() : state.close()),
      toggle: () => (state.isOpen ? state.close() : state.open()),
      point: null,
      setPoint: () => {},
    }),
    [state],
  )
  const ref = useCallback(
    (el: Element | null) => {
      triggerRef.current = el as HTMLElement | null
      locate(el)
    },
    [locate],
  )
  const { 'aria-describedby': describes, ...on } = triggerProps
  return {
    trigger: { ...on, ref },
    describes,
    layer,
    panel: (
      <Provider
        values={[
          [OverlayTriggerStateContext, overlay],
          [
            PopoverContext,
            {
              trigger: 'PreviewTrigger',
              triggerRef,
              ref: popoverRef,
              isNonModal: true,
              shouldSkipAnimation: state.shouldSkipAnimation,
              ...popoverProps,
            },
          ],
        ]}
      >
        <Popover
          ref={raise}
          {...surface({
            surface: true,
            className: cn('mc-preview', className),
          })}
          style={
            { zIndex: undefined, '--trigger-width': '0px' } as CSSProperties
          }
          UNSTABLE_portalContainer={portal}
        >
          {details}
        </Popover>
      </Provider>
    ),
  }
}

/** Shows `details` for its one focusable child on hover, focus or a long press. */
export function Preview({ details, children, className }: PreviewProps) {
  usePressableStyle()
  const { trigger, describes, panel, layer } = usePreview(details, className)
  return (
    <>
      {/* As React Aria's Focusable does: the child's own tabIndex stands. */}
      <Trigger
        child={children as ReactElement<Own>}
        tabIndex={0}
        {...trigger}
        aria-describedby={describes}
      />
      {layer}
      {panel}
    </>
  )
}
