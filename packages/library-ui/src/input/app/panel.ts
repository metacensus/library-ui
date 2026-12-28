import { cn } from '../../ground/cn.js'

/** The trigger's edge a panel lines up with. */
export type Align = 'start' | 'end'

/** The gap between every floating panel and its trigger, in px. */
export const OFFSET = 6

/** The milliseconds the pointer rests on a Tooltip or a Preview before it
 *  opens. */
export const HOVER_DELAY = 400

/** A floating panel's place and class, shared by Menu, Popover, ValueControl,
 *  Combobox and the previews; it grows from its trigger, `OFFSET` away. React
 *  Aria sets a z-index inline; dropping it leaves `.mc-popover`'s layer.
 *  `surface` is the Popover's: 320 to 480px wide and a 120ms fade in. */
export const panel = ({
  align = 'start',
  className,
  surface = false,
}: {
  align?: Align
  className?: string
  surface?: boolean
}) => ({
  placement: `bottom ${align}` as const,
  offset: OFFSET,
  className: cn(
    'mc-popover mc-grow',
    surface && 'mc-popover-surface',
    className,
  ),
  style: { zIndex: undefined },
})
