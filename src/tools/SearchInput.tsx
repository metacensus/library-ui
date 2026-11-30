import {
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { cn } from './cn.js'
import { Field, Input, Label } from './form.js'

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
  }

/** A search input whose clear button, or Escape, empties it; controlled with
 *  `value`, else not. A `label` shows above it; without one, `aria-label`
 *  names it. */
export function SearchInput({
  label,
  value,
  defaultValue = '',
  onChange,
  clearLabel = 'Clear search',
  className,
  onKeyDown,
  ...props
}: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState(defaultValue)
  const current = value ?? own
  const clearable = current !== '' && !props.disabled && !props.readOnly

  const set = (next: string) => {
    if (value === undefined) setOwn(next)
    onChange?.(next)
  }
  // The button unmounts as it clears, so focus goes back to the input.
  const clear = () => {
    set('')
    input.current!.focus()
  }

  return (
    <Field className={cn('mc-search', className)}>
      {label !== undefined && <Label>{label}</Label>}
      <div className="mc-search-box">
        <Input
          {...props}
          ref={input}
          type="search"
          className="mc-search-input"
          value={current}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            onKeyDown?.(e)
            // Prevented, Escape clears the input and leaves a Dialog open;
            // in an empty input it passes on, and closes the Dialog.
            if (e.key === 'Escape' && clearable && !e.defaultPrevented) {
              e.preventDefault()
              clear()
            }
          }}
        />
        {clearable && (
          <button
            type="button"
            className="mc-search-clear"
            aria-label={clearLabel}
            onClick={clear}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        )}
      </div>
    </Field>
  )
}
