import { createElement, useCallback, useState } from 'react'
import { cn } from '../../ground/cn.js'

/** The trigger's edge a panel lines up with. */
export type Align = 'start' | 'end'

/** The gap between every floating panel and its trigger, in px. */
export const OFFSET = 6

/** A floating panel's place and class, shared by Menu, Popover, Combobox and
 *  the previews; it grows from its trigger, `OFFSET` away. React Aria sets a
 *  z-index inline; dropping it leaves `.mc-popover`'s layer. */
export const panel = ({
  align = 'start',
  className,
}: {
  align?: Align
  className?: string
}) => ({
  placement: `bottom ${align}` as const,
  offset: OFFSET,
  className: cn('mc-popover mc-grow', className),
  style: { zIndex: undefined },
})

/** Where a panel paints: in the body, or inside a modal `<dialog>`, in a
 *  `popover="manual"` layer within it, so it shows in the top layer above
 *  the dialog. Render `layer` beside the trigger, where it finds the dialog
 *  round it, and spread `portal` on the React Aria Popover or Tooltip; React
 *  Aria places the panel from the layer's offset parent. */
export function usePanel() {
  const [layer, setLayer] = useState<HTMLSpanElement | null>(null)
  const inDialog = Boolean(layer?.closest('dialog'))
  // The layer shows while a panel is in it.
  const raise = useCallback(
    (panel: HTMLElement | null) => {
      if (!layer || !inDialog) return
      const shown = layer.matches(':popover-open')
      if (panel && !shown) layer.showPopover()
      else if (!panel && shown) layer.hidePopover()
    },
    [layer, inDialog],
  )
  return {
    layer: createElement('span', {
      ref: setLayer,
      popover: 'manual',
      className: 'mc-panel-layer',
    }),
    portal: {
      ref: raise,
      UNSTABLE_portalContainer: inDialog ? layer! : undefined,
    },
  }
}
