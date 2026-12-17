import { Popover } from '@metacensus/library-ui'

export function About() {
  return (
    <Popover trigger="About this data">
      <p>
        Counts are drawn from the public census tables and updated each year.
      </p>
      <a href="#Popover">Read the method</a>
    </Popover>
  )
}

export function Help() {
  return (
    <Popover
      trigger={
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" />
          <path d="M8 7v4M8 4.5v.5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      }
      label="Help"
    >
      <p>Named by the trigger's label, since the trigger is an icon.</p>
    </Popover>
  )
}

export function Actions() {
  return (
    <Popover trigger="Actions">
      {(close) => (
        <button type="button" onClick={close}>
          Done
        </button>
      )}
    </Popover>
  )
}
