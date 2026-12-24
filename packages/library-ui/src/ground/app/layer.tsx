import {
  useCallback,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'

/** Where a floating panel portals. A modal `<dialog>` holds its content in the
 *  browser's top layer, above any z-index, so a panel opened from inside one
 *  portals into an empty popover in it, shown while the panel is. Elsewhere
 *  `portal` is undefined and the panel sits at its role in `--mc-layer-*`.
 *  Put `locate` on any element of the opener, `raise` on the panel, `portal` on
 *  the panel's `UNSTABLE_portalContainer` and `layer` beside the opener. The
 *  opener and the panel are held in `refs`, for the overlay stack. */
export function useLayer(): {
  refs: {
    trigger: RefObject<HTMLElement | null>
    panel: RefObject<HTMLElement | null>
  }
  locate: (opener: Element | null) => void
  raise: (panel: HTMLElement | null) => void
  portal: HTMLSpanElement | undefined
  layer: ReactNode
} {
  const trigger = useRef<HTMLElement | null>(null)
  const panel = useRef<HTMLElement | null>(null)
  const [inDialog, setInDialog] = useState(false)
  const [node, setNode] = useState<HTMLSpanElement | null>(null)
  const locate = useCallback((opener: Element | null) => {
    trigger.current = opener as HTMLElement | null
    if (opener) setInDialog(Boolean(opener.closest('dialog')))
  }, [])
  const raise = useCallback(
    (el: HTMLElement | null) => {
      panel.current = el
      if (!node) return
      const shown = node.matches(':popover-open')
      if (el && !shown) node.showPopover()
      else if (!el && shown) node.hidePopover()
    },
    [node],
  )
  return {
    refs: { trigger, panel },
    locate,
    raise,
    portal: node ?? undefined,
    layer: inDialog && (
      <span ref={setNode} popover="manual" className="mc-layer" />
    ),
  }
}
