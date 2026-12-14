import { cn } from '../../ground/cn.js'

/** A floating panel's place and class, shared by Menu, Popover, Combobox and
 *  the previews. React Aria sets a z-index inline; dropping it leaves
 *  `.mc-popover`'s layer. */
export const panel = ({
  align = 'start',
  className,
}: {
  align?: 'start' | 'end'
  className?: string
}) => ({
  placement: `bottom ${align}` as const,
  className: cn('mc-popover', className),
  style: { zIndex: undefined },
})
