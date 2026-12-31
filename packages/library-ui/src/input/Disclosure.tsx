import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../ground/cn.js'
import { ChevronRightIcon } from '../glyphs/icons/ChevronRightIcon.js'

/** How many controls in `box` hold a value: a field typed into, a box
 *  checked, a group of radios answered, a select off its first option. */
function counted(box: HTMLElement) {
  const set = new Set<string>()
  box
    .querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >('input:not([type="hidden"]), select, textarea')
    .forEach((el, i) => {
      const radio = el.type === 'radio'
      const on =
        el instanceof HTMLInputElement && (radio || el.type === 'checkbox')
          ? el.checked
          : el instanceof HTMLSelectElement
            ? el.selectedIndex > 0
            : el.value !== ''
      // A group of radios is one answer.
      if (on) set.add(radio && el.name ? `radio:${el.name}` : String(i))
    })
  return set.size
}

/** A section a reader opens on request, a native `<details>`: `label` in its
 *  summary, then how many controls inside hold a value, "2 set", so a closed
 *  section never hides a value. Inside a `Form` it opens itself when a Field
 *  inside is invalid on submit, and recounts when its form resets. It opens
 *  and closes with no JS. */
export function Disclosure({
  label,
  set,
  setLabel = (count) => `${count} set`,
  defaultOpen = false,
  className,
  children,
}: {
  /** The summary's words, "More options". */
  label: ReactNode
  /** How many are set, where the caller knows; else counted from the
   *  controls inside as they change. */
  set?: number
  setLabel?: (count: number) => string
  defaultOpen?: boolean
  className?: string
  children: ReactNode
}) {
  const body = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(0)
  const [rising, setRising] = useState(false)
  // The open state last seen, so the `toggle` a browser fires for a
  // `defaultOpen` section as it is inserted leaves it still.
  const shown = useRef(defaultOpen)
  useEffect(() => {
    const box = body.current
    if (!box) return
    setOwn(counted(box))
    // A reset fires before the controls clear, so it recounts after.
    const form = box.closest('form')
    const reset = () => setTimeout(() => setOwn(counted(box)))
    form?.addEventListener('reset', reset)
    return () => form?.removeEventListener('reset', reset)
  }, [])
  const count = set ?? own
  const recount = () => {
    if (body.current) setOwn(counted(body.current))
  }
  return (
    <details
      className={cn('mc-disclosure', className)}
      open={defaultOpen || undefined}
      onToggle={(event) => {
        const open = event.currentTarget.open
        if (open === shown.current) return
        shown.current = open
        setRising(open)
      }}
    >
      <summary className="mc-disclosure-summary">
        <ChevronRightIcon className="mc-disclosure-chevron" />
        <span className="mc-disclosure-label">{label}</span>
        {count > 0 && (
          <span className="mc-disclosure-count mc-numeric">
            {setLabel(count)}
          </span>
        )}
      </summary>
      <div
        ref={body}
        className={cn('mc-disclosure-body', rising && 'mc-rise')}
        onInput={recount}
        onChange={recount}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setRising(false)
        }}
      >
        {children}
      </div>
    </details>
  )
}
