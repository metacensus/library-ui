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
import { trimPaste } from './trimPaste.js'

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
    /** Called as the user types, once an IME's composition ends, and once
     *  with `''` when the input clears. */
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
  onPaste,
  onCompositionEnd,
  ...props
}: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null)
  const spinning = useShownBusy(pending)
  const [own, setOwn] = useState(defaultValue)
  // An IME's half-formed text, shown but not yet the query.
  const [draft, setDraft] = useState<string>()
  const current = draft ?? value ?? own
  const clearable = current !== '' && !props.disabled && !props.readOnly

  const set = (next: string) => {
    setDraft(undefined)
    if (value === undefined) setOwn(next)
    onChange?.(next)
  }
  // The button unmounts as it clears, so focus goes back to the input.
  const clear = () => {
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
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          {...props}
          ref={input}
          type="search"
          className="mc-search-input"
          value={current}
          // WebKit ends a composition before its last input, which then
          // repeats the text composed; Firefox ends one it never showed
          // after the input that typed it.
          onChange={(e) => {
            if ((e.nativeEvent as InputEvent).isComposing)
              setDraft(e.target.value)
            else if (e.target.value !== current) set(e.target.value)
          }}
          onCompositionEnd={(e) => {
            onCompositionEnd?.(e)
            if (draft !== undefined) set(e.currentTarget.value)
          }}
          onFocus={(e) => {
            setFocused(true)
            onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            onBlur?.(e)
          }}
          onPaste={(e) => {
            onPaste?.(e)
            trimPaste(e)
          }}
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
