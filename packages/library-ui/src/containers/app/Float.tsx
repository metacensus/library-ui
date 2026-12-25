import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { Swap } from '../../motion/Swap.js'

/** A round icon button fixed to the viewport whose panel, laid out at its
 *  open size, grows from it when pressed, its icon blurring into a close
 *  mark while open. Pressing the button again, Escape,
 *  a press elsewhere or Tab out closes it; focus moves into the panel on open
 *  and back to the button on Escape or a second press. Where it sits, and its
 *  panel's width, are the caller's class. */
export function Float({
  className,
  label,
  icon,
  children,
}: {
  className?: string
  label: string
  icon: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const first =
      panel.current?.querySelector<HTMLElement>('input[type=radio]:checked') ??
      panel.current?.querySelector<HTMLElement>(
        'a[href], button, input, select, textarea',
      )
    first?.focus({ preventScroll: true })
    const close = (e: PointerEvent) => {
      // The button's parent is the whole float.
      if (!button.current?.parentElement?.contains(e.target as Node))
        setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  return (
    <div
      className={cn('mc-float', className)}
      data-open={open || undefined}
      // Safari does not focus a control it is clicked on: no `relatedTarget`
      // means focus went nowhere a page can name, not that it left.
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget))
          setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        button.current?.focus()
        setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className="mc-float-button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (open) button.current?.focus()
          setOpen(!open)
        }}
      >
        <Swap value={open ? 'open' : 'shut'} effect="blur">
          {open ? <CloseIcon /> : icon}
        </Swap>
      </button>
      <div ref={panel} id={panelId} className="mc-float-panel">
        <div className="mc-float-body">{children}</div>
      </div>
    </div>
  )
}
