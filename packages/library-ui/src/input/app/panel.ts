import { cn } from '../../ground/cn.js'

/** The trigger's edge a panel lines up with. */
export type Align = 'start' | 'end'

/** A floating panel's place and class, shared by Menu, Popover, Combobox and
 *  the previews; it grows from its trigger. React Aria sets a z-index inline; dropping it leaves
 *  `.mc-popover`'s layer. */
export const panel = ({
  align = 'start',
  className,
}: {
  align?: Align
  className?: string
}) => ({
  placement: `bottom ${align}` as const,
  className: cn('mc-popover mc-grow', className),
  style: { zIndex: undefined },
})
