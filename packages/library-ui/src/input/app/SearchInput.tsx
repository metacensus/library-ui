import {
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { cn } from '../../ground/cn.js'
import { useShownBusy } from '../../ground/busy.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { ProgressIcon } from '../../glyphs/icons/ProgressIcon.js'
import { Swap } from '../../motion/Swap.js'
import { Field, Input, Label } from '../form.js'
import { IconButton } from './IconButton.js'
import { SearchIcon } from './SearchIcon.js'
import { useOverlay } from '../../ground/app/overlay.js'
import { useComposedText } from '../composed.js'

type Naming =
  | { label: ReactNode; 'aria-label'?: undefined }
  | { label?: undefined; 'aria-label': string }

type SearchInputProps = Naming &
  Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'defaultValue' | 'onChange' | 'aria-label' | 'children'
  > & {
    value?: string
    defaultValue?: string
    /** Called as the user types, and once with `''` when the input clears. */
    onChange?: (value: string) => void
    clearLabel?: string
    /** Results are on their way: once the wait has lasted `--mc-delay-wait`,
     *  the search glyph turns to a spinner. */
    pending?: boolean
  }

/** A search input, a search glyph at its start, whose clear button, or
 *  Escape, empties it; controlled with `value`, else not. A `label` shows
 *  above it; without one, `aria-label` names it. */
export function SearchInput({
  label,
  value,
  defaultValue = '',
  onChange,
  clearLabel = 'Clear search',
  pending = false,
  className,
  onFocus,
  onBlur,
  onKeyDown,
  onCompositionStart,
  onCompositionEnd,
  ...props
}: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null)
  const spinning = useShownBusy(pending)
  const [own, setOwn] = useState(defaultValue)
  const current = value ?? own
  const set = (next: string) => {
    if (value === undefined) setOwn(next)
    onChange?.(next)
  }
  // A composition's fragments show in the input and report as the word it
  // ends in.
  const { live, feed, reset, on } = useComposedText(set)
  const clearable =
    (live ?? current) !== '' && !props.disabled && !props.readOnly
  // The button unmounts as it clears, so focus goes back to the input.
  const clear = () => {
    reset()
    set('')
    input.current!.focus()
  }
  // Escape clears while the input holds focus and text, and in an empty one
  // passes on.
  const [focused, setFocused] = useState(false)
  useOverlay('field', focused && clearable, { close: clear })

  return (
    <Field className={cn('mc-search', className)}>
      {/* Label spreads its props over the Field's id: pass `htmlFor` only when set. */}
      {label !== undefined && (
        <Label {...(props.id !== undefined && { htmlFor: props.id })}>
          {label}
        </Label>
      )}
      <div className="mc-search-box">
        <Swap
          value={spinning ? 'pending' : 'idle'}
          effect="blur"
          className="mc-search-glyph"
        >
          {spinning ? (
            <ProgressIcon className="mc-search-spin" />
          ) : (
            <SearchIcon />
          )}
        </Swap>
        <Input
          autoComplete="off"
          {...props}
          ref={input}
          type="search"
          className="mc-search-input"
          value={live ?? current}
          onChange={(e) => feed(e.target.value)}
          onFocus={(e) => {
            setFocused(true)
            onFocus?.(e)
          }}
          {...on({
            onKeyDown,
            onCompositionStart,
            onCompositionEnd,
            onBlur: (e) => {
              setFocused(false)
              onBlur?.(e)
            },
          })}
        />
        {clearable && (
          <IconButton
            icon={<CloseIcon />}
            label={clearLabel}
            variant="text"
            className="mc-search-clear"
            onClick={clear}
          />
        )}
      </div>
    </Field>
  )
}
