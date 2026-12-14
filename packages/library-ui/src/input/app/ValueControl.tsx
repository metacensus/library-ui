import { useId, type ReactNode } from 'react'
import { Button } from 'react-aria-components/Button'
import { Dialog, DialogTrigger, Popover } from 'react-aria-components/Popover'
import { icon } from '../../glyphs/icons/icon.js'
import { cn } from '../../ground/cn.js'
import { panel } from './panel.js'

const ChevronDownIcon = icon('ChevronDownIcon', 'Lucide chevron-down', [
  'm6 9 6 6 6-6',
])

type ValueControlProps = {
  /** What the value is: shown small above it, and the trigger's name. */
  name: string
  /** The value now. */
  value: string
  /** A value another party proposes: marked at rest by a dot, and shown in
   *  place of `value` while `previewing`. */
  proposal?: string
  /** Shows `proposal` on the agent's fill, with "was" `value` beneath. */
  previewing?: boolean
  /** The panel the trigger opens, where the value is changed. */
  children: ReactNode
  /** On the wrapper that holds the trigger. */
  className?: string
}

/** A labelled value: its name over its value, with a caret that opens a
 *  panel, as a Popover does. With a `proposal` an 8px dot marks it pending;
 *  `previewing` shows the proposal on a solid agent fill, its ring pulsing
 *  once as it turns on, with "was" the value beneath. The trigger is named
 *  "name: value" and described by the proposal, in words. Its width holds
 *  whichever of the value and the proposal shows. */
export function ValueControl({
  name,
  value,
  proposal,
  previewing = false,
  children,
  className,
}: ValueControlProps) {
  const said = useId()
  const proposed = proposal !== undefined
  const preview = proposed && previewing
  const description = !proposed
    ? undefined
    : preview
      ? `Proposed, was ${value}`
      : `Proposed: ${proposal}`
  return (
    <span className={cn('mc-value-control', className)}>
      <DialogTrigger>
        <Button
          className="mc-value-control-trigger"
          aria-haspopup="dialog"
          aria-label={`${name}: ${preview ? proposal : value}`}
          aria-describedby={description ? said : undefined}
          data-previewing={preview ? '' : undefined}
        >
          <span className="mc-value-control-name">{name}</span>{' '}
          <span className="mc-value-control-slot">
            <span
              className="mc-value-control-value"
              aria-hidden={preview || undefined}
            >
              {value}
            </span>
            {proposed && (
              <span
                className="mc-value-control-proposal"
                aria-hidden={!preview || undefined}
              >
                {proposal}
              </span>
            )}
            {proposed && !preview && (
              <span className="mc-value-control-dot" aria-hidden="true" />
            )}
          </span>
          <ChevronDownIcon className="mc-value-control-caret" />
        </Button>
        <Popover {...panel({ className: 'mc-value-control-panel' })}>
          <Dialog aria-label={name}>{children}</Dialog>
        </Popover>
      </DialogTrigger>
      {preview && (
        <span className="mc-value-control-was" aria-hidden="true">
          was {value}
        </span>
      )}
      {description && (
        <span id={said} hidden>
          {description}
        </span>
      )}
    </span>
  )
}
