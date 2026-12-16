import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { cn } from '../../ground/cn.js'
import { useOverlay } from '../../ground/app/overlay.js'

/** A round icon button fixed to the viewport that grows into its panel when
 *  pressed. Pressing the button again, Escape, a press elsewhere or Tab out
 *  closes it; focus moves into the panel on open and back to the button on
 *  Escape, a second press or a press on nothing focusable. Where it sits, and
 *  its panel's width, are the caller's class. */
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
  useOverlay('popover', open, {
    close: () => setOpen(false),
    trigger: button,
  })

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
      if (button.current?.parentElement?.contains(e.target as Node)) return
      setOpen(false)
      // A press on nothing focusable leaves focus nowhere; one on a control
      // leaves it where the engine puts it, which Safari does not name.
      if (
        !panel.current?.contains(document.activeElement) ||
        (e.target as Element).closest?.(
          'a[href], button, input, select, textarea, [tabindex]',
        )
      )
        return
      const ended = new AbortController()
      const { signal } = ended
      document.addEventListener(
        'pointerup',
        () => {
          ended.abort()
          if (
            !document.activeElement ||
            document.activeElement === document.body
          )
            button.current?.focus({ preventScroll: true })
        },
        { signal },
      )
      document.addEventListener('pointercancel', () => ended.abort(), {
        signal,
      })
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
        {icon}
      </button>
      <div ref={panel} id={panelId} className="mc-float-panel">
        <div className="mc-float-body">{children}</div>
      </div>
    </div>
  )
}
