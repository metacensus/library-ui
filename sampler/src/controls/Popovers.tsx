import { useState } from 'react'
import { Dialog, Popover } from '@metacensus/library-ui'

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

export function Opener() {
  return (
    <Popover
      opener={
        <button type="button" aria-label="Sort and filter Year">
          Year
        </button>
      }
      label="Year"
    >
      <p>Opened from the app's own button, which keeps its name.</p>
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

export function Opens() {
  const [open, setOpen] = useState<'drawer' | 'dialog' | null>(null)
  const done = () => setOpen(null)
  return (
    <>
      <Popover trigger="Open from here">
        {(close) => (
          <div className="row">
            {(['drawer', 'dialog'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => {
                  close()
                  setOpen(kind)
                }}
              >
                As a {kind}
              </button>
            ))}
          </div>
        )}
      </Popover>
      <Dialog
        side="end"
        title="From a popover"
        open={open === 'drawer'}
        onClose={done}
      />
      <Dialog title="From a popover" open={open === 'dialog'} onClose={done} />
    </>
  )
}
