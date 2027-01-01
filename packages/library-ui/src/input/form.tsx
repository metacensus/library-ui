import {
  Children,
  Fragment,
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ClipboardEvent,
  type FocusEvent,
  type FormEvent,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '../ground/cn.js'
import { AlertIcon } from '../glyphs/icons/AlertIcon.js'
import { Button, type ButtonProps } from './Button.js'
import { formatCount } from '../ground/count.js'
import { room, trimPaste } from './trimPaste.js'

/** The messages a field says for each native constraint it fails, by the
 *  `ValidityState` key; the browser's `validationMessage` for the rest. */
export type ValidityMessages = Partial<
  Record<Exclude<keyof ValidityState, 'valid'>, string>
>

const VALIDITY = [
  'valueMissing',
  'typeMismatch',
  'patternMismatch',
  'tooShort',
  'tooLong',
  'rangeUnderflow',
  'rangeOverflow',
  'stepMismatch',
  'badInput',
  'customError',
] as const

type FormStatus = 'idle' | 'pending' | 'done' | 'failed'

type FormState = {
  status: FormStatus
  error?: ReactNode
  /** Adds a check the Form runs on submit, which shows its error and gives
   *  the invalid control, or null; returns the removal. */
  register: (check: () => HTMLElement | null) => () => void
}

const FormContext = createContext<FormState | null>(null)

const filled = (node: ReactNode): boolean =>
  Children.toArray(node).some((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? filled(child.props.children)
      : child !== '',
  )

const subscribeNever = () => () => {}

/** False on the server and while hydrating, true once hydrated: what a
 *  component draws differently once its script runs. Internal. */
export const useHydrated = () =>
  useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  )

/** The native constraints of the controls in `box`, checked as focus leaves
 *  it once they have been typed in or changed, again on each input once it
 *  shows an error, and on its Form's submit; a reset of the form round it
 *  clears the error. With `off`, nothing is checked, as a field inside
 *  another field leaves the checking to that one. Internal: Field and Choice
 *  are the fields that use it. */
export function useValidation(
  box: RefObject<HTMLElement | null>,
  messages?: ValidityMessages,
  off = false,
) {
  const [error, setError] = useState<string | null>(null)
  const form = useContext(FormContext)
  const check = useCallback(() => {
    const invalid = Array.from(
      box.current?.querySelectorAll<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >('input, select, textarea') ?? [],
    ).find((el) => el.willValidate && !el.validity.valid)
    if (!invalid) {
      setError(null)
      return null
    }
    const failed = VALIDITY.find((key) => invalid.validity[key])
    setError((failed && messages?.[failed]) || invalid.validationMessage)
    return invalid
  }, [box, messages])
  const latest = useRef(check)
  useEffect(() => {
    latest.current = check
  })
  useEffect(
    () => (off ? undefined : form?.register(() => latest.current())),
    [form, off],
  )
  const used = useRef(false)
  useEffect(() => {
    const owner = box.current?.closest('form')
    if (off || !owner) return
    const reset = () => {
      used.current = false
      setError(null)
    }
    owner.addEventListener('reset', reset)
    return () => owner.removeEventListener('reset', reset)
  }, [box, off])
  const recheck = () => {
    used.current = true
    if (error !== null) check()
  }
  return {
    error: off ? null : error,
    events: off
      ? {}
      : {
          onBlur: (event: FocusEvent<HTMLElement>) => {
            if (
              used.current &&
              !event.currentTarget.contains(event.relatedTarget)
            )
              check()
          },
          onInput: recheck,
          onChange: recheck,
        },
  }
}

type FormProps = Omit<
  FormHTMLAttributes<HTMLFormElement>,
  'onSubmit' | 'noValidate'
> & {
  /** Called once per valid submit with the form's data. A returned promise
   *  holds the form pending until it settles: resolved is done, rejected is
   *  failed, saying the rejection's message unless `error` is given. */
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    data: FormData,
  ) => void | Promise<unknown>
  /** The submit's state, where the caller holds it, as a form library's
   *  `handleSubmit` needs, since it resolves on invalid input too. */
  status?: FormStatus
  /** What failed, shown above the actions while `failed`. */
  error?: ReactNode
  /** How long done shows, in ms, after each change into done. */
  doneFor?: number
}

/** A form that times its Fields' checks, guards its submit and answers it in
 *  place. Until it hydrates the browser's own validation stands in. A submit checks every Field and calls nothing while one is
 *  invalid: each shows its error, a closed Disclosure holding one opens, and
 *  focus moves to the first. A submit while pending is dropped. Its
 *  `SubmitButton` and `FormActions` read its state. */
export function Form({
  onSubmit,
  status,
  error,
  doneFor = 1500,
  className,
  children,
  ...props
}: FormProps) {
  const self = useRef<HTMLFormElement>(null)
  const hydrated = useHydrated()
  const checks = useRef(new Set<() => HTMLElement | null>())
  const register = useCallback((check: () => HTMLElement | null) => {
    checks.current.add(check)
    return () => void checks.current.delete(check)
  }, [])
  const [own, setOwn] = useState<{ status: FormStatus; error?: string }>({
    status: 'idle',
  })
  const current = status ?? own.status

  // Done shows for `doneFor` after each change into it, then reads as idle.
  const [seen, setSeen] = useState(current)
  const [expired, setExpired] = useState(false)
  if (current !== seen) {
    setSeen(current)
    setExpired(false)
  }
  useEffect(() => {
    if (current !== 'done') return
    const timer = setTimeout(() => setExpired(true), doneFor)
    return () => clearTimeout(timer)
  }, [current, doneFor])
  const shown = current === 'done' && expired ? 'idle' : current

  const sending = useRef(false)
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (shown === 'pending' || sending.current) return
    const form = event.currentTarget
    const invalid = [...checks.current]
      .map((check) => check())
      .filter((el): el is HTMLElement => el !== null)
      .sort((a, b) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
          ? -1
          : 1,
      )
    if (invalid.length) {
      // Open each fold round an invalid control before focus moves to one.
      for (const el of invalid)
        for (
          let fold = el.closest('details');
          fold && form.contains(fold);
          fold = fold.parentElement?.closest('details') ?? null
        )
          fold.open = true
      invalid[0]!.focus()
      return
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const result = onSubmit(event, new FormData(form, submitter))
    if (status !== undefined || !(result instanceof Promise)) return
    sending.current = true
    setOwn({ status: 'pending' })
    result.then(
      () => {
        sending.current = false
        setOwn({ status: 'done' })
      },
      (reason: unknown) => {
        sending.current = false
        setOwn({
          status: 'failed',
          error: reason instanceof Error ? reason.message : String(reason),
        })
      },
    )
  }

  useEffect(() => {
    if (
      process.env.NODE_ENV !== 'production' &&
      !self.current?.querySelector(
        'button[type="submit"], input[type="submit"]',
      )
    )
      console.warn('Form holds no submit button, so Enter cannot submit it.')
  }, [])

  return (
    <FormContext.Provider
      value={{ status: shown, error: error ?? own.error, register }}
    >
      <form
        ref={self}
        {...props}
        noValidate={hydrated}
        aria-busy={shown === 'pending' || undefined}
        className={cn('mc-form', className)}
        onSubmit={submit}
      >
        {children}
      </form>
    </FormContext.Provider>
  )
}

type Counter = { length: number; max: number }

type FieldState = {
  id: string
  labelId: string
  errorId: string
  descriptionId?: string
  invalid: boolean
  optional: boolean
  /** A Textarea's count against its `maxLength`, drawn in the hint row. */
  count: (counter: Counter | null) => void
  /** A paste `maxLength` cut, to that many characters, or null for one that
   *  fit; the hint row says it until focus leaves or a key is typed. */
  cut: (max: number | null) => void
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

/** Whether a Field surrounds the caller. */
export const useInField = () => useContext(FieldContext) !== null

/** The id of the Field's Label, for a control whose popup it also names. */
export const useLabelId = () => useContext(FieldContext)?.labelId

const cutNotice = (max: number) => `Paste cut to ${formatCount(max)} characters`

/** Tells the Field whether a paste fits the room `maxLength` leaves, given
 *  the text that will land. */
const sayCut = (
  field: FieldState | null,
  el: HTMLInputElement | HTMLTextAreaElement,
  text: string,
) =>
  // A textarea stores a newline as one character, whatever the clipboard held.
  field?.cut(
    text.replace(/\r\n?/g, '\n').length > room(el) ? el.maxLength : null,
  )

const NO_HELP = {
  autoCapitalize: 'none',
  autoCorrect: 'off',
  spellCheck: false,
} as const
/** The hints a keyboard gets from an Input's `type`; `text` has none, a name
 *  wanting the platform's capitals. */
const TYPING: Record<string, InputHTMLAttributes<HTMLInputElement>> = {
  email: { ...NO_HELP, inputMode: 'email' },
  url: { ...NO_HELP, inputMode: 'url' },
  tel: { ...NO_HELP, inputMode: 'tel' },
  search: { ...NO_HELP, inputMode: 'search', enterKeyHint: 'search' },
  password: NO_HELP,
}

/** The types whose pasted text loses the whitespace at its ends. */
const TRIMMED = new Set(['text', 'search', 'email', 'url', 'tel'])

/** A count against a limit, `n of max`, heard politely from 90% of it. */
function Count({ length, max }: Counter) {
  return (
    <span className="mc-field-count mc-numeric">
      <span aria-hidden="true">
        {formatCount(length)} of {formatCount(max)}
      </span>
      <span aria-live="polite" className="mc-visually-hidden">
        {length >= 0.9 * max
          ? `${formatCount(length)} of ${formatCount(max)}`
          : ''}
      </span>
    </span>
  )
}

/** One labelled control: its label, its hint, the control and its error, in
 *  that order. Label and control find each other. It checks its control's
 *  native constraints (`required`, `type`, `pattern`, the min, max and length
 *  limits) as focus leaves it once typed in, then on each input while it
 *  shows an error, and on its Form's submit, saying `messages` or the
 *  browser's message; a form reset clears it. A given `error` always wins, so
 *  a form library keeps its own. */
export function Field({
  error,
  description,
  optional = false,
  messages,
  className,
  children,
}: {
  error?: ReactNode
  /** The hint, under the label; it stays while the error shows. */
  description?: ReactNode
  /** Draws "(optional)" after the label. */
  optional?: boolean
  messages?: ValidityMessages
  className?: string
  children: ReactNode
}) {
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const checked = useValidation(box, messages)
  const [counter, setCounter] = useState<Counter | null>(null)
  const count = useCallback(
    (next: Counter | null) =>
      setCounter((was) =>
        was?.length === next?.length && was?.max === next?.max ? was : next,
      ),
    [],
  )
  const [cutTo, setCutTo] = useState<number | null>(null)
  const described = filled(description)
  const shown = filled(error) ? error : checked.error
  const state = {
    id,
    labelId: `${id}-label`,
    errorId: `${id}-error`,
    descriptionId: described ? `${id}-description` : undefined,
    invalid: Boolean(shown),
    optional,
    count,
    cut: setCutTo,
  }
  const [first, ...rest] = Children.toArray(children)
  return (
    <FieldContext.Provider value={state}>
      <div
        ref={box}
        className={cn('mc-field', className)}
        data-invalid={state.invalid || undefined}
        {...checked.events}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setCutTo(null)
        }}
        onKeyDown={(event) => {
          if (!event.metaKey && !event.ctrlKey) setCutTo(null)
        }}
      >
        {first}
        {(described || counter || cutTo !== null) && (
          <div className="mc-field-hint">
            {described && (
              <p
                id={state.descriptionId}
                className="mc-field-description mc-type-caption"
              >
                {description}
              </p>
            )}
            {cutTo !== null && (
              <p className="mc-field-cut mc-type-caption" aria-hidden="true">
                {cutNotice(cutTo)}
              </p>
            )}
            {counter && <Count {...counter} />}
          </div>
        )}
        {rest}
        {shown && <FieldError id={state.errorId}>{shown}</FieldError>}
        <span aria-live="polite" className="mc-visually-hidden">
          {cutTo === null ? '' : cutNotice(cutTo)}
        </span>
      </div>
    </FieldContext.Provider>
  )
}

export function Label({
  className,
  id,
  children,
  ...props
}: LabelHTMLAttributes<HTMLLabelElement>) {
  const field = useContext(FieldContext)
  return (
    <label
      id={field?.labelId ?? id}
      className={cn('mc-label mc-type-label', className)}
      htmlFor={props.htmlFor ?? field?.id}
      {...props}
    >
      {children}
      {field?.optional && (
        <span className="mc-field-optional"> (optional)</span>
      )}
    </label>
  )
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, onPaste, ...props }, ref) {
  const control = useControl(props)
  const field = useContext(FieldContext)
  const type = props.type ?? 'text'
  return (
    <input
      ref={ref}
      className={cn('mc-control', className)}
      {...TYPING[type]}
      {...props}
      {...control}
      onPaste={(event: ClipboardEvent<HTMLInputElement>) => {
        onPaste?.(event)
        if (event.defaultPrevented) return
        const raw = event.clipboardData.getData('text')
        const trims = TRIMMED.has(type)
        sayCut(field, event.currentTarget, trims ? raw.trim() || raw : raw)
        if (trims) trimPaste(event)
      }}
    />
  )
})

/** A textarea that grows with its content, from `rows` lines (3 by default)
 *  until it scrolls past 20. With `maxLength` it counts, `n of max`, at the
 *  end of its Field's hint row. In a form, Cmd or Ctrl+Enter submits it as
 *  Enter in an input does, through its first submit button. */
export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea(
  {
    className,
    rows = 3,
    maxLength,
    onInput,
    onKeyDown,
    onPaste,
    style,
    ...props
  },
  ref,
) {
  const control = useControl(props)
  const field = useContext(FieldContext)
  const count = field?.count
  const own = useRef<HTMLTextAreaElement | null>(null)
  const both = useCallback(
    (el: HTMLTextAreaElement | null) => {
      own.current = el
      if (typeof ref === 'function') ref(el)
      else if (ref) ref.current = el
    },
    [ref],
  )
  const [typed, setTyped] = useState(
    () => String(props.value ?? props.defaultValue ?? '').length,
  )
  // A form's reset event comes before its controls are reset.
  useEffect(() => {
    const form = own.current?.form
    if (!form) return
    const reset = () =>
      setTimeout(() => setTyped(own.current?.value.length ?? 0))
    form.addEventListener('reset', reset)
    return () => form.removeEventListener('reset', reset)
  }, [])
  const length = props.value === undefined ? typed : String(props.value).length
  useEffect(() => {
    count?.(maxLength === undefined ? null : { length, max: maxLength })
  }, [count, length, maxLength])
  useEffect(() => () => count?.(null), [count])
  const area = (
    <textarea
      ref={both}
      rows={rows}
      maxLength={maxLength}
      className={cn('mc-control mc-textarea', className)}
      style={{ '--mc-rows': rows, ...style } as CSSProperties}
      onInput={(event) => {
        setTyped(event.currentTarget.value.length)
        onInput?.(event)
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        const { form } = event.currentTarget
        if (
          !form ||
          event.defaultPrevented ||
          event.key !== 'Enter' ||
          !(event.metaKey || event.ctrlKey) ||
          event.nativeEvent.isComposing ||
          event.keyCode === 229
        )
          return
        event.preventDefault()
        if (event.repeat) return
        const submitter = [...form.elements].find(
          (el): el is HTMLButtonElement | HTMLInputElement =>
            (el instanceof HTMLButtonElement ||
              el instanceof HTMLInputElement) &&
            el.type === 'submit',
        )
        if (submitter && !submitter.disabled) form.requestSubmit(submitter)
      }}
      autoCapitalize="sentences"
      autoCorrect="on"
      spellCheck
      enterKeyHint="enter"
      {...props}
      {...control}
      onPaste={(event) => {
        onPaste?.(event)
        if (!event.defaultPrevented)
          sayCut(
            field,
            event.currentTarget,
            event.clipboardData.getData('text'),
          )
      }}
    />
  )
  if (count || maxLength === undefined) return area
  return (
    <>
      {area}
      <Count length={length} max={maxLength} />
    </>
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

/** A field's error: `AlertIcon` and the words in the alert ink, rising into
 *  place as it appears. */
export function FieldError({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={cn('mc-error mc-rise', className)} {...props}>
      <AlertIcon className="mc-error-icon" />
      <span>{children}</span>
    </p>
  )
}

/** A group of Fields under a legend and an optional hint, drawn as one
 *  region; a Fieldset inside another draws only its legend. */
export function Fieldset({
  legend,
  hint,
  className,
  children,
  ...props
}: Omit<HTMLAttributes<HTMLFieldSetElement>, 'children'> & {
  legend: ReactNode
  hint?: ReactNode
  disabled?: boolean
  children: ReactNode
}) {
  const id = useId()
  return (
    <fieldset
      {...props}
      aria-describedby={hint ? `${id}-hint` : props['aria-describedby']}
      className={cn('mc-fieldset', className)}
    >
      <legend className="mc-fieldset-legend mc-type-subheading">
        {legend}
      </legend>
      {hint && (
        <p id={`${id}-hint`} className="mc-fieldset-hint mc-type-caption">
          {hint}
        </p>
      )}
      {children}
    </fieldset>
  )
}

type SubmitButtonProps = Omit<
  Extract<ButtonProps, { href?: undefined }>,
  'type' | 'variant' | 'state' | 'pendingLabel' | 'doneLabel'
> & {
  /** Its words while the Form is pending, "Sending invite". */
  pendingLabel: string
  /** Its words once done, "Invite sent". */
  doneLabel: string
}

/** The Form's primary submit, a `Button` whose state is the Form's: pending,
 *  then done, and back to idle on failure, so its own words read as the
 *  retry. */
export function SubmitButton({
  pendingLabel,
  doneLabel,
  ...props
}: SubmitButtonProps) {
  const status = useContext(FormContext)?.status
  return (
    <Button
      {...props}
      type="submit"
      state={status === 'pending' || status === 'done' ? status : 'idle'}
      pendingLabel={pendingLabel}
      doneLabel={doneLabel}
    />
  )
}

/** How many of `node` are solid: a SubmitButton, or a primary Button. */
const solids = (node: ReactNode) =>
  Children.toArray(node).filter(
    (child) =>
      isValidElement<{ variant?: string }>(child) &&
      (child.type === SubmitButton ||
        (child.type === Button &&
          (child.props.variant ?? 'primary') === 'primary')),
  ).length

/** A form's action row: `action`, the one primary, then `secondaryActions`,
 *  then `actionStatus`, and `destructiveAction` at the far end, in the order
 *  Tab takes them. The Form's failure is said above the row, in a
 *  `role="alert"` line. Below 24rem of its own width the buttons stack, full
 *  width, in the same order. */
export function FormActions({
  action,
  secondaryActions,
  destructiveAction,
  actionStatus,
  className,
}: {
  /** The one primary, usually a `SubmitButton`. */
  action: ReactElement
  /** Cancel and its like, `variant="text"`. */
  secondaryActions?: ReactNode
  /** A `danger` secondary `Button`. */
  destructiveAction?: ReactNode
  /** A `StatusLine` or its like, beside the buttons. */
  actionStatus?: ReactNode
  className?: string
}) {
  const form = useContext(FormContext)
  const primaries = solids(action)
  const extra = solids([secondaryActions, destructiveAction])
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') return
    if (primaries !== 1)
      console.warn('FormActions: `action` is not a primary Button.')
    if (extra > 0)
      console.warn('FormActions: a second solid Button is in the row.')
  }, [primaries, extra])
  return (
    <div className={cn('mc-form-actions', className)}>
      <div role="alert" className="mc-form-alert">
        {form?.status === 'failed' && filled(form.error) && (
          <p className="mc-error mc-rise">
            <AlertIcon className="mc-error-icon" />
            <span>{form.error}</span>
          </p>
        )}
      </div>
      <div className="mc-form-actions-row">
        {action}
        {secondaryActions}
        {actionStatus}
        {destructiveAction && (
          <span className="mc-form-actions-destructive">
            {destructiveAction}
          </span>
        )}
      </div>
    </div>
  )
}
