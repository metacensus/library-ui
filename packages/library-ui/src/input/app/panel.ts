import { cn } from '../../ground/cn.js'

/** The trigger's edge a panel lines up with. */
export type Align = 'start' | 'end'

/** A floating panel's place and class, shared by Menu, Popover, ValueControl,
 *  Combobox and the previews. React Aria sets a z-index inline; dropping it
 *  leaves `.mc-popover`'s layer. `surface` is the Popover's: 320 to 480px wide
 *  and grown from its trigger as it fades in. */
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
  className: cn('mc-popover', surface && 'mc-popover-surface', className),
  style: { zIndex: undefined },
})
