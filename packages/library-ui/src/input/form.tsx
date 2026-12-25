import {
  Children,
  Fragment,
  createContext,
  forwardRef,
  isValidElement,
  useContext,
  useId,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '../ground/cn.js'

type FieldState = {
  id: string
  labelId: string
  errorId: string
  descriptionId?: string
  invalid: boolean
}

const FieldContext = createContext<FieldState | null>(null)

/** A control's id, `aria-describedby` and `aria-invalid`, from the Field around
 *  it unless set. */
export function useControl(props: {
  id?: string
  'aria-describedby'?: string
  'aria-invalid'?: InputHTMLAttributes<HTMLInputElement>['aria-invalid']
}) {
  const field = useContext(FieldContext)
  const own =
    props['aria-describedby'] ?? (field?.invalid ? field.errorId : undefined)
  return {
    id: props.id ?? field?.id,
    'aria-describedby': field?.descriptionId
      ? [field.descriptionId, own].filter(Boolean).join(' ')
      : own,
    'aria-invalid': props['aria-invalid'] ?? (field?.invalid || undefined),
  }
}

/** The id of the Field's Label, for a control whose popup it also names. */
export const useLabelId = () => useContext(FieldContext)?.labelId

const hasContent = (node: ReactNode): boolean =>
  Children.toArray(node).some((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? hasContent(child.props.children)
      : child !== '',
  )

/** One labelled control, its description and its error. Label and control find
 *  each other. The description sits after the first child, the label. */
export function Field({
  error,
  description,
  className,
  children,
}: {
  error?: ReactNode
  description?: ReactNode
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const described = hasContent(description)
  const state = {
    id,
    labelId: `${id}-label`,
    errorId: `${id}-error`,
    descriptionId: described ? `${id}-description` : undefined,
    invalid: Boolean(error),
  }
  const [first, ...rest] = Children.toArray(children)
  return (
    <FieldContext.Provider value={state}>
      <div className={cn('mc-field', className)}>
        {first}
        {described && (
          <p id={state.descriptionId} className="mc-field-description">
            {description}
          </p>
        )}
        {rest}
        {error && <FieldError id={state.errorId}>{error}</FieldError>}
      </div>
    </FieldContext.Provider>
  )
}

export function Label({
  className,
  id,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  const field = useContext(FieldContext)
  return (
    <label
      id={field?.labelId ?? id}
      className={cn('mc-label', className)}
      htmlFor={props.htmlFor ?? field?.id}
      {...props}
    />
  )
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  const control = useControl(props)
  return (
    <input
      ref={ref}
      className={cn('mc-control', className)}
      {...props}
      {...control}
    />
  )
})

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, style, ...props }, ref) {
  const control = useControl(props)
  return (
    <textarea
      ref={ref}
      // `rows` is the starting height of a textarea that grows with its text.
      style={{ '--mc-rows': props.rows ?? 2, ...style } as CSSProperties}
      className={cn('mc-control', className)}
      {...props}
      {...control}
    />
  )
})

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, ...props }, ref) {
  const control = useControl(props)
  return (
    <select
      ref={ref}
      className={cn('mc-control', className)}
      {...props}
      {...control}
    />
  )
})

export const Checkbox = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode }
>(function Checkbox({ label, className, ...props }, ref) {
  const control = useControl(props)
  return (
    <label className={cn('mc-choice', className)}>
      <input
        ref={ref}
        type="checkbox"
        className="mc-choice-input"
        {...props}
        {...control}
      />
      <span>{label}</span>
    </label>
  )
})

/** A field's error text, in the alert ink. */
export function FieldError({
  className,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('mc-error', className)} {...props} />
}
