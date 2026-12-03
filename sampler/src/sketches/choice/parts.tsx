// The proposed Tabs (two modes), Stepper, ChoiceCards, ToggleGroup and
// ConfirmDialog, sketched. SegmentedControl and RadioGroup are the library's.
// Proposal only: nothing here is exported from library-ui.
import { Button, Dialog } from '@metacensus/library-ui'
import {
  createContext,
  useContext,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

// ---------------------------------------------------------------- X-ray

export const XrayContext = createContext(false)

/** Names the element it wraps, and why it was picked, when x-ray is on. */
export function Named({
  name,
  why,
  keys,
  children,
}: {
  name: string
  why: string
  keys: string
  children: ReactNode
}) {
  const on = useContext(XrayContext)
  return (
    <div className="ch-named" data-xray={on || undefined}>
      {on && (
        <p className="ch-tag" aria-hidden>
          <strong>{name}</strong> · {why}
          <span>Keys: {keys}</span>
        </p>
      )}
      {children}
    </div>
  )
}

// ---------------------------------------------------------------- Tabs

type Tab<V extends string> = { value: V; label: string }

/** A label that keeps its width when it turns bold. */
const Steady = ({
  label,
  children,
}: {
  label: string
  children?: ReactNode
}) => (
  <span className="ch-steady" data-label={label}>
    {children ?? label}
  </span>
)

/**
 * Link mode: tabs that go somewhere. A nav of links; the one you are on
 * carries aria-current. The address changes, and Back works.
 */
export function TabLinks<V extends string>({
  label,
  tabs,
  current,
  href,
}: {
  label: string
  tabs: Tab<V>[]
  current: V
  href: (v: V) => string
}) {
  return (
    <nav aria-label={label} className="ch-tabs">
      {tabs.map((t) => (
        <a
          key={t.value}
          href={href(t.value)}
          className="ch-tab"
          aria-current={t.value === current ? 'page' : undefined}
        >
          <Steady label={t.label} />
        </a>
      ))}
    </nav>
  )
}

/**
 * Panel mode: tabs that swap what is shown here. A tablist; arrows move
 * between tabs, Tab moves into the panel. The address does not change.
 */
export function TabPanels<V extends string>({
  label,
  tabs,
  value,
  onChange,
  children,
}: {
  label: string
  tabs: Tab<V>[]
  value: V
  onChange: (v: V) => void
  children: ReactNode
}) {
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const move = (e: KeyboardEvent) => {
    const at = tabs.findIndex((t) => t.value === value)
    const to =
      e.key === 'ArrowRight'
        ? (at + 1) % tabs.length
        : e.key === 'ArrowLeft'
          ? (at - 1 + tabs.length) % tabs.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? tabs.length - 1
              : -1
    if (to < 0) return
    e.preventDefault()
    onChange(tabs[to]!.value)
    list.current?.querySelectorAll<HTMLButtonElement>('[role=tab]')[to]?.focus()
  }
  return (
    <div>
      <div
        ref={list}
        role="tablist"
        aria-label={label}
        className="ch-tabs"
        onKeyDown={move}
      >
        {tabs.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`${id}-${t.value}`}
            aria-controls={`${id}-panel`}
            aria-selected={t.value === value}
            tabIndex={t.value === value ? 0 : -1}
            className="ch-tab"
            onClick={() => onChange(t.value)}
          >
            <Steady label={t.label} />
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${value}`}
        tabIndex={0}
        className="ch-tabpanel"
      >
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Stepper

/** Where a record is in an ordered process. It shows; it is not a control. */
export function Stepper({
  label,
  steps,
  current,
}: {
  label: string
  steps: string[]
  current: number
}) {
  return (
    <ol className="ch-stepper" aria-label={label}>
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'next'
        return (
          <li
            key={s}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="ch-step-mark" aria-hidden>
              {state === 'done' ? '✓' : i + 1}
            </span>
            {s}
            <span className="ch-hidden">
              {state === 'done' ? ', done' : state === 'next' ? ', to do' : ''}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

// ---------------------------------------------------------------- ChoiceCards

/** One of a few options that each need a sentence to explain. Radios inside. */
export function ChoiceCards<V extends string>({
  legend,
  name,
  options,
  value,
  onChange,
  disabled,
}: {
  legend: ReactNode
  name: string
  options: { value: V; label: string; description: string; tone?: string }[]
  value?: V
  onChange: (v: V) => void
  disabled?: boolean
}) {
  return (
    <fieldset className="ch-cards" disabled={disabled}>
      <legend className="mc-label">{legend}</legend>
      <div className="ch-cards-grid">
        {options.map((o) => (
          <label key={o.value} className="ch-card" data-tone={o.tone}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span className="ch-card-label">{o.label}</span>
            <span className="ch-card-desc">{o.description}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// ---------------------------------------------------------------- ToggleGroup

/** Several options, each on or off by itself. Buttons with aria-pressed. */
export function ToggleGroup<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: V; label: string }[]
  value: V[]
  onChange: (v: V[]) => void
}) {
  const id = useId()
  return (
    <div className="ch-toggles-wrap">
      <span className="mc-label" id={id}>
        {label}
      </span>
      <div role="group" aria-labelledby={id} className="ch-toggles">
        {options.map((o) => {
          const on = value.includes(o.value)
          return (
            <button
              key={o.value}
              type="button"
              className="ch-toggle"
              aria-pressed={on}
              onClick={() =>
                onChange(
                  on ? value.filter((v) => v !== o.value) : [...value, o.value],
                )
              }
            >
              <Steady label={`✓ ${o.label}`}>
                <span>
                  <span aria-hidden>{on ? '✓ ' : ''}</span>
                  {o.label}
                </span>
              </Steady>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- ConfirmDialog

/** A question before a step that can't be taken back. Says what will happen. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirm,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  children: ReactNode
  confirm: string
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Dialog open={open} onClose={onCancel} title={title}>
      {children}
      <div className="ch-confirm-row">
        <Button onClick={onConfirm}>{confirm}</Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Dialog>
  )
}
