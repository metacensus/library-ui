import {
  cloneElement,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react'
import {
  Focusable,
  Tooltip as AriaTooltip,
  TooltipTrigger,
} from 'react-aria-components/Tooltip'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlayState } from '../../ground/app/overlay.js'

type TooltipProps = {
  label: string
  /** One focusable element showing only an icon. */
  children: ReactElement
}

/** Names an icon-only control by `label`, and shows the name above it 400 ms
 *  after the pointer rests on it and at once on keyboard focus. The name is
 *  heard once, from `aria-label`: the trigger is described by nothing, and the
 *  words shown are hidden from assistive technology. */
export function Tooltip({ label, children }: TooltipProps) {
  return (
    <Tip shown={label} label={label}>
      {children}
    </Tip>
  )
}

/** `Tooltip` showing `shown`, for a child named by `label` or, without it,
 *  by its own `aria-labelledby` over the same words. */
export function Tip({
  shown,
  label,
  children,
}: {
  shown: ReactNode
  label?: string
  children: ReactElement
}) {
  usePressableStyle()
  const { locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('tooltip')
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
        ref={raise}
        className="mc-tooltip mc-grow"
        style={{ zIndex: undefined }}
        UNSTABLE_portalContainer={portal}
        offset={6}
        render={(props) => <div {...props} aria-hidden="true" />}
      >
        {shown}
      </AriaTooltip>
    </TooltipTrigger>
  )
}
