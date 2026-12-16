import { useCallback, useState, type ReactNode } from 'react'

/** Where a floating panel portals. A modal `<dialog>` holds its content in the
 *  browser's top layer, above any z-index, so a panel opened from inside one
 *  portals into an empty popover in it, shown while the panel is. Elsewhere
 *  `portal` is undefined and the panel sits at its role in `--mc-layer-*`.
 *  Put `locate` on any element of the opener, `raise` on the panel, `portal` on
 *  the panel's `UNSTABLE_portalContainer` and `layer` beside the opener. */
export function useLayer(): {
  locate: (opener: Element | null) => void
  raise: (panel: HTMLElement | null) => void
  portal: HTMLDivElement | undefined
  layer: ReactNode
} {
  const [inDialog, setInDialog] = useState(false)
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const locate = useCallback((opener: Element | null) => {
    if (opener) setInDialog(Boolean(opener.closest('dialog')))
  }, [])
  const raise = useCallback(
    (panel: HTMLElement | null) => {
      if (!node) return
      const shown = node.matches(':popover-open')
      if (panel && !shown) node.showPopover()
      else if (!panel && shown) node.hidePopover()
    },
    [node],
  )
  return {
    locate,
    raise,
    portal: node ?? undefined,
    layer: inDialog && (
      <div ref={setNode} popover="manual" className="mc-layer" />
    ),
  }
}
