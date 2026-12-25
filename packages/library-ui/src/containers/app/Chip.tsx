import { useId, type HTMLAttributes } from 'react'
import { cn } from '../../ground/cn.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { Tip } from '../../input/app/Tooltip.js'

type ChipProps = HTMLAttributes<HTMLSpanElement> & {
  family?: 'purple' | 'grey' | 'red' | 'blue'
  /** Draws a remove control after the label, only when given. Focus moves to
   *  the next Chip's control among the siblings, else the previous one's,
   *  before this runs; with neither, it is the consumer's to place, usually
   *  on the input that adds Chips. */
  onRemove?: () => void
  /** The control's verb; its name and Tooltip are this and the Chip's text:
   *  "Remove warfarin". */
  removeLabel?: string
}

/** A small label in a family's tint fill, with its bold ink and border. Its
 *  `children` are plain content, text or marks with no id or control: a
 *  removable Chip renders them twice, in its label and its Tooltip. */
export function Chip({
  family = 'purple',
  className,
  children,
  onRemove,
  removeLabel = 'Remove',
  ...props
}: ChipProps) {
  const id = useId()
  return (
    <span className={cn('mc-chip', `mc-chip-${family}`, className)} {...props}>
      {onRemove ? (
        <>
          <span id={`${id}-label`}>{children}</span>
          <span id={`${id}-verb`} hidden>
            {removeLabel}
          </span>
          <Tip
            shown={
              <>
                {removeLabel} {children}
              </>
            }
          >
            <button
              type="button"
              className="mc-chip-remove"
              aria-labelledby={`${id}-verb ${id}-label`}
              onClick={(event) => {
                const controls = [
                  ...(event.currentTarget.parentElement?.parentElement?.querySelectorAll<HTMLElement>(
                    ':scope > .mc-chip > .mc-chip-remove',
                  ) ?? []),
                ]
                const at = controls.indexOf(event.currentTarget)
                ;(controls[at + 1] ?? controls[at - 1])?.focus()
                onRemove()
              }}
            >
              <CloseIcon />
            </button>
          </Tip>
        </>
      ) : (
        children
      )}
    </span>
  )
}
