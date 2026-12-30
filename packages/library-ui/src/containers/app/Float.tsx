import { useContext, type ReactNode } from 'react'
import { OverlayTriggerStateContext } from 'react-aria-components/Dialog'
import { cn } from '../../ground/cn.js'
import type { Align } from '../../input/app/panel.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { Swap } from '../../motion/Swap.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { Popover } from './Popover.js'

/** A round icon button fixed to the viewport, opening `children` in a
 *  Popover; while it is open the icon blurs into a close mark. Where it sits
 *  is the caller's class; `align` is the panel's edge that lines up with the
 *  button. */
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
  usePressableStyle()
  return (
    <div className={cn('mc-float', className)}>
      <Popover trigger={<FloatIcon icon={icon} />} label={label} align={align}>
        {children}
      </Popover>
    </div>
  )
}

/** The button's icon, read from the open state of the Popover round it. */
function FloatIcon({ icon }: { icon: ReactNode }) {
  const open = useContext(OverlayTriggerStateContext)?.isOpen ?? false
  return (
    <Swap value={open ? 'open' : 'shut'} effect="blur">
      {open ? <CloseIcon /> : icon}
    </Swap>
  )
}
