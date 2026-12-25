import type { ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import type { Align } from '../../input/app/panel.js'
import { Popover } from './Popover.js'

/** A round icon button fixed to the viewport, opening `children` in a
 *  Popover. Where it sits is the caller's class; `align` is the panel's edge
 *  that lines up with the button. */
export function Float({
  className,
  label,
  icon,
  align,
  children,
}: {
  className?: string
  label: string
  icon: ReactNode
  align?: Align
  children: ReactNode
}) {
  return (
    <div className={cn('mc-float', className)}>
      <Popover trigger={icon} label={label} align={align}>
        {children}
      </Popover>
    </div>
  )
}
