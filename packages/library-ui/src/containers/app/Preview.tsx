import {
  cloneElement,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import { Focusable } from 'react-aria-components/Focusable'
import { Popover } from 'react-aria-components/Popover'
import { PreviewTrigger } from 'react-aria-components/PreviewTrigger'
import { cn } from '../../ground/cn.js'
import { panel } from '../../input/app/panel.js'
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
function Trigger({
  child,
  locate,
  ...injected
}: Own & {
  child: ReactElement<Own>
  locate: (opener: Element | null) => void
}) {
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
      if (pressed) click(new MouseEvent('click', { bubbles: true }))
    }
  }
  return cloneElement(child, {
    ...props,
    ref: (el: Element | null) => {
      locate(el)
      setRef(injected.ref, el)
      setRef((child.props as Own).ref, el)
    },
  } as Own)
}

/** Shows `details` for its one focusable child, on the Popover's surface.
 *  Hover or keyboard focus opens it after 600 ms, and so does a long press on a
 *  touch screen. Escape, blur or the pointer leaving closes it, and the pointer
 *  may cross onto it. While it is open it describes the child, after any
 *  description the child has of its own; the child keeps its name and its
 *  press. Until hydrated it is the child alone. */
export function Preview({ details, children, className }: PreviewProps) {
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('popover')
  return (
    <PreviewTrigger {...overlay}>
      <Focusable>
        <Trigger child={children as ReactElement<Own>} locate={locate} />
      </Focusable>
      {layer}
      <Popover
        ref={raise}
        {...panel({ surface: true, className: cn('mc-preview', className) })}
        style={{ zIndex: undefined, '--trigger-width': '0px' } as CSSProperties}
        UNSTABLE_portalContainer={portal}
      >
        {details}
      </Popover>
    </PreviewTrigger>
  )
}
