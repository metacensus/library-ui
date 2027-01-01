import {
  useContext,
  type ContextType,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react'
import {
  ComboBox,
  ComboBoxStateContext,
  Input,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
} from 'react-aria-components/ComboBox'
import { useFilter } from 'react-aria-components/Autocomplete'
import { OverlayTriggerStateContext } from 'react-aria-components/Dialog'
import { Header } from 'react-aria-components/ListBox'
import { AlertIcon } from '../../glyphs/icons/AlertIcon.js'
import { CheckIcon } from '../../glyphs/icons/CheckIcon.js'
import { CloseIcon } from '../../glyphs/icons/CloseIcon.js'
import { ProgressIcon } from '../../glyphs/icons/ProgressIcon.js'
import { cn } from '../../ground/cn.js'
import { Button } from '../Button.js'
import { useControl, useLabelId } from '../form.js'
import { panel } from './panel.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlay } from '../../ground/app/overlay.js'
import { trimPaste } from '../trimPaste.js'
import { useComposedText } from '../composed.js'

/** The open list, held in the overlay stack: Escape closes it and restores the
 *  picked text before anything it sits in. */
function OpenList() {
  const state = useContext(ComboBoxStateContext)
  useOverlay('field', Boolean(state?.isOpen), { close: () => state?.revert() })
  return null
}

type State = NonNullable<ContextType<typeof ComboBoxStateContext>>

/** Holds React Aria's state in `into`, for where the text is reported from
 *  outside it. */
function Tracked({ into }: { into: RefObject<State | null> }) {
  const state = useContext(ComboBoxStateContext)
  useEffect(() => {
    into.current = state
  })
  return null
}

/** Drawn while the open list holds an option: under options still listed
 *  while new ones are fetched, the searching row, which an empty list draws
 *  in their place. */
function Listed({ children }: { children: ReactNode }) {
  const state = useContext(ComboBoxStateContext)
  return state && state.collection.size > 0 ? children : null
}

/** How long after the list opens a scroll event does not close it. */
const SETTLING = 100

/** Holds the list open through the scroll that comes with it opening. React
 *  Aria closes a list as any scroll event reaches it, but an input that takes
 *  focus scrolls into view first, and its scroll event is delivered after the
 *  list has opened from that focus, so the list opened and closed again as
 *  the browser's own scroll arrived. A scroll after the list has settled
 *  closes it. React Aria offers no switch for close-on-scroll, so `close` of
 *  the state it reads is held for `SETTLING` ms when a scroll event calls it. */
function Settling({ children }: { children: ReactNode }) {
  const state = useContext(OverlayTriggerStateContext)
  const opened = useRef(0)
  const open = Boolean(state?.isOpen)
  useLayoutEffect(() => {
    if (open) opened.current = performance.now()
  }, [open])
  const held = useMemo(
    () =>
      state && {
        ...state,
        close: () => {
          if (
            window.event?.type === 'scroll' &&
            performance.now() - opened.current < SETTLING
          )
            return
          state.close()
        },
      },
    [state],
  )
  return (
    <OverlayTriggerStateContext value={held ?? null}>
      {children}
    </OverlayTriggerStateContext>
  )
}

export type ComboboxSection<T> = { title: string; items: readonly T[] }

type Picks<T, K extends string> =
  | {
      multiple?: false
      /** Picked: controlled with `value`, `null` picking none, else not. */
      value?: NoInfer<K> | null
      defaultValue?: NoInfer<K> | null
      onChange?: (key: NoInfer<K> | null, item: T | undefined) => void
      removeLabel?: undefined
    }
  | {
      /** Many picks, each a removable chip in the field before the input. */
      multiple: true
      value?: readonly NoInfer<K>[]
      defaultValue?: readonly NoInfer<K>[]
      onChange?: (keys: NoInfer<K>[], items: T[]) => void
      /** The verb a chip's remove says before its label, "Remove". */
      removeLabel?: string
    }

type ComboboxProps<T, K extends string> = Picks<T, K> & {
  /** The records as they come; or `sections`, each under a heading. */
  items?: readonly T[]
  sections?: readonly ComboboxSection<T>[]
  itemKey: (item: T) => K
  /** The option's accessible name, and the text the filter matches. */
  itemLabel: (item: T) => string
  /** Draws the option; by default its label, with the run matching the typed
   *  text set heavier. */
  renderItem?: (item: T) => ReactNode
  itemDisabled?: (item: T) => boolean
  /** The typed text, controlled where the consumer fetches matches. */
  inputValue?: string
  onInputChange?: (text: string) => void
  /** Default true: contains, case- and accent-insensitive in the locale.
   *  False: items arrive filtered. */
  filter?: boolean
  /** Default 'input'; 'focus' opens the list as the input takes focus. */
  openOn?: 'input' | 'focus'
  /** Submits the picked key, or each picked key. */
  name?: string
  placeholder?: string
  disabled?: boolean
  /** The list's text when nothing matches. */
  emptyLabel?: string
  /** Matches are being fetched: the list is `aria-busy`, and once the wait
   *  has lasted `--mc-delay-wait` it says `loadingLabel` by a spinner, under
   *  the options it still lists, which dim. */
  loading?: boolean
  loadingLabel?: string
  /** The fetch failed: said under the input, where the Field's error
   *  goes, with `retryLabel` calling `onRetry` beside it where it is given. */
  loadError?: ReactNode
  onRetry?: () => void
  retryLabel?: string
  id?: string
  /** Its name outside a Field; inside one, the Field's Label names it. */
  'aria-label'?: string
  'aria-describedby'?: string
  className?: string
  ref?: Ref<HTMLInputElement>
}

const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()

/** `label`, its first run matching `typed`, ignoring case and accents as the
 *  filter does, set heavier. */
function matched(label: string, typed: string) {
  const want = fold(typed.trim())
  const chars = Array.from(label)
  // Where each character's folded form starts in the folded label.
  const starts: number[] = []
  let folded = ''
  for (const char of chars) {
    starts.push(folded.length)
    folded += fold(char)
  }
  const at = want ? folded.indexOf(want) : -1
  const from = starts.indexOf(at)
  if (from < 0) return label
  const to = starts.findIndex((start) => start >= at + want.length)
  const end = to < 0 ? chars.length : to
  // One span, so a flex option keeps the label one run of text.
  return (
    <span>
      {chars.slice(0, from).join('')}
      <span className="mc-combobox-match">
        {chars.slice(from, end).join('')}
      </span>
      {chars.slice(end).join('')}
    </span>
  )
}

/** A text input that filters a list of records and picks one, or with
 *  `multiple` many, the ARIA combobox with a listbox popup. Inside a Field it
 *  takes the Field's id, label, description and error. Many picks show as
 *  chips in the field before the input: a pick clears the text and keeps the
 *  list closed and focus in the input, picked records leave the list, a fresh
 *  Backspace in an empty input removes the last pick, and a chip's remove
 *  returns focus to the input. */
export function Combobox<T, K extends string = string>({
  items = [],
  sections,
  itemKey,
  itemLabel,
  renderItem,
  itemDisabled,
  filter = true,
  openOn = 'input',
  placeholder,
  disabled,
  emptyLabel = 'No matches',
  loading = false,
  loadingLabel = 'Searching',
  loadError,
  onRetry,
  retryLabel = 'Try again',
  className,
  ref,
  ...props
}: ComboboxProps<T, K>) {
  usePressableStyle()
  const control = useControl(props)
  const labelId = useLabelId()
  const { locate, raise, portal, layer } = useLayer()

  // The typed text, mirrored so the matched run can be drawn.
  const [ownText, setOwnText] = useState('')
  const typed = props.inputValue ?? ownText
  const type = (text: string) => {
    setOwnText(text)
    props.onInputChange?.(text)
  }
  // A composition shows its fragments and types the word it ends in.
  // The word a composition ends in reaches React Aria's input when no last
  // `input` event carried it.
  const state = useRef<State | null>(null)
  const { live, feed, reset, on } = useComposedText((text) => {
    type(text)
    if (state.current && state.current.inputValue !== text)
      state.current.setInputValue(text)
  })
  const { contains } = useFilter({ sensitivity: 'base' })

  // Many picks, held here unless controlled.
  const [ownKeys, setOwnKeys] = useState<readonly K[]>(
    (props.multiple && props.defaultValue) || [],
  )
  const keys = props.multiple ? (props.value ?? ownKeys) : []
  // Each removal is its own leaving chip, under its own id.
  const [leaving, setLeaving] = useState<{ key: K; at: number; id: number }[]>(
    [],
  )
  const removals = useRef(0)
  const [said, setSaid] = useState('')
  // A pick mounts a fresh picker, which takes focus with its list closed.
  const [picks, setPicks] = useState(0)
  const input = useRef<HTMLInputElement | null>(null)
  useEffect(() => {
    if (picks) input.current?.focus()
  }, [picks])

  const all = sections ? sections.flatMap((s) => s.items) : items
  const byKey = (key: K) => all.find((item) => itemKey(item) === key)
  const labelOf = (key: K) => {
    const item = byKey(key)
    return item === undefined ? key : itemLabel(item)
  }
  const pickable = (list: readonly T[]) =>
    props.multiple ? list.filter((item) => !keys.includes(itemKey(item))) : list
  const setKeys = (next: K[]) => {
    if (!props.multiple) return
    if (props.value === undefined) setOwnKeys(next)
    props.onChange?.(
      next,
      next.map(byKey).filter((item): item is T => item !== undefined),
    )
  }
  const remove = (key: K) => {
    const id = ++removals.current
    setLeaving((was) => [...was, { key, at: keys.indexOf(key), id }])
    setKeys(keys.filter((k) => k !== key))
    setSaid(`Removed ${labelOf(key)}`)
    input.current?.focus()
  }

  const draw = renderItem ?? ((item: T) => matched(itemLabel(item), typed))
  const option = (item: T) => (
    <ListBoxItem
      key={itemKey(item)}
      id={itemKey(item)}
      textValue={itemLabel(item)}
      isDisabled={itemDisabled?.(item)}
      className="mc-combobox-option"
    >
      {({ isSelected }) => (
        <>
          {draw(item)}
          {isSelected && <CheckIcon className="mc-combobox-check" />}
        </>
      )}
    </ListBoxItem>
  )
  const searching = (
    <p className="mc-combobox-empty mc-combobox-searching">
      <ProgressIcon className="mc-combobox-spin" />
      {loadingLabel}
    </p>
  )
  const empty = () =>
    loading ? searching : <p className="mc-combobox-empty">{emptyLabel}</p>

  const picker = (
    <ComboBox
      key={picks}
      ref={locate}
      id={control.id}
      aria-label={props['aria-label']}
      aria-labelledby={props['aria-label'] ? undefined : labelId}
      {...(props.multiple
        ? {
            value: null,
            onChange: (key) => {
              if (key === null) return
              setKeys([...keys, key as K])
              reset()
              type('')
              setPicks((n) => n + 1)
            },
          }
        : {
            value: props.value,
            defaultValue: props.defaultValue,
            onChange: (key) =>
              props.onChange?.(key as K | null, byKey(key as K)),
            name: props.name,
          })}
      inputValue={
        props.multiple
          ? (live ?? typed)
          : props.inputValue === undefined
            ? undefined
            : (live ?? props.inputValue)
      }
      onInputChange={feed}
      // Matches the typed text, not the fragment React Aria's input holds.
      defaultFilter={filter ? (text) => contains(text, typed) : () => true}
      menuTrigger={openOn}
      isDisabled={disabled}
      // The Field holds the error, so the browser is not told one.
      isInvalid={Boolean(control['aria-invalid'])}
      validationBehavior="aria"
      allowsEmptyCollection
      className={cn('mc-combobox', !props.multiple && className)}
    >
      <Input
        ref={(el) => {
          input.current = el
          if (typeof ref === 'function') ref(el)
          else if (ref) ref.current = el
        }}
        className={props.multiple ? 'mc-combobox-input' : 'mc-control'}
        placeholder={placeholder}
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="done"
        onPaste={trimPaste}
        aria-describedby={control['aria-describedby']}
        {...on({
          onKeyDown: (e) => {
            if (
              e.key === 'Backspace' &&
              !e.repeat &&
              !e.nativeEvent.isComposing &&
              e.keyCode !== 229 &&
              e.currentTarget.value === '' &&
              keys.length
            )
              remove(keys.at(-1)!)
          },
        })}
      />
      <Settling>
        <Popover
          ref={raise}
          {...panel({ className: 'mc-combobox-panel' })}
          UNSTABLE_portalContainer={portal}
        >
          <ListBox
            className="mc-combobox-list"
            // React Aria passes no `aria-busy` through, so it is set here.
            ref={(el) => {
              if (loading) el?.setAttribute('aria-busy', 'true')
              else el?.removeAttribute('aria-busy')
            }}
            renderEmptyState={empty}
          >
            {sections
              ? sections.map((section) => (
                  <ListBoxSection key={section.title} id={section.title}>
                    <Header className="mc-combobox-header">
                      {section.title}
                    </Header>
                    {pickable(section.items).map(option)}
                  </ListBoxSection>
                ))
              : pickable(items).map(option)}
          </ListBox>
          {loading && <Listed>{searching}</Listed>}
        </Popover>
      </Settling>
      {layer}
      <OpenList />
      <Tracked into={state} />
    </ComboBox>
  )
  // Rendered wherever a fetch can fail, so a screen reader hears the failure
  // as it fills.
  const failure = (loadError || onRetry) && (
    <div role="alert" className="mc-combobox-alert">
      {loadError && (
        <p className="mc-error mc-combobox-failed">
          <AlertIcon className="mc-error-icon" />
          <span>{loadError}</span>
          {onRetry && (
            <Button
              variant="text"
              size="compact"
              className="mc-combobox-retry"
              onClick={onRetry}
            >
              {retryLabel}
            </Button>
          )}
        </p>
      )}
    </div>
  )
  if (!props.multiple)
    return (
      <>
        {picker}
        {failure}
      </>
    )

  // A removed chip stays where it was while it fades out.
  const chips: { key: K; gone?: number }[] = keys.map((key) => ({ key }))
  for (const { key, at, id } of leaving)
    chips.splice(Math.min(at, chips.length), 0, { key, gone: id })
  const verb = props.removeLabel ?? 'Remove'
  return (
    <>
      <div
        className={cn('mc-combobox-many mc-control', className)}
        data-invalid={control['aria-invalid'] || undefined}
        data-disabled={disabled || undefined}
        onMouseDown={(event) => {
          const target = event.target as Element
          if (disabled || target === input.current || target.closest('button'))
            return
          event.preventDefault()
          input.current?.focus()
        }}
      >
        {chips.map(({ key, gone }) => (
          <span
            key={gone ? `${key} gone ${gone}` : key}
            className="mc-chip mc-chip-purple mc-combobox-chip"
            data-exiting={gone ? true : undefined}
            aria-hidden={gone ? true : undefined}
            inert={gone !== undefined}
            onAnimationEnd={(event) => {
              if (gone && event.target === event.currentTarget)
                setLeaving((was) => was.filter((l) => l.id !== gone))
            }}
          >
            {labelOf(key)}
            <button
              type="button"
              className="mc-chip-remove"
              aria-label={`${verb} ${labelOf(key)}`}
              disabled={disabled}
              onClick={() => remove(key)}
            >
              <CloseIcon />
            </button>
          </span>
        ))}
        {picker}
        {props.name !== undefined &&
          keys.map((key) => (
            <input key={key} type="hidden" name={props.name} value={key} />
          ))}
        <span aria-live="polite" className="mc-visually-hidden">
          {said}
        </span>
      </div>
      {failure}
    </>
  )
}
