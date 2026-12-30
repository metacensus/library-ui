import { useState } from 'react'
import { CloseIcon, Menu, PlusIcon, QuoteIcon } from '@metacensus/library-ui'

export function Actions() {
  const [last, setLast] = useState('none')
  return (
    <div>
      <Menu
        trigger="Actions"
        onAction={setLast}
        items={[
          {
            id: 'rename',
            label: 'Rename',
            description: 'Everyone sees the new name.',
            shortcut: 'R',
          },
          {
            id: 'duplicate',
            label: 'Duplicate',
            icon: <PlusIcon />,
            shortcut: 'D',
          },
          { id: 'archive', label: 'Archive', disabled: true },
          {
            id: 'delete',
            label: 'Delete',
            icon: <CloseIcon />,
            description: 'It cannot be undone.',
            danger: true,
          },
          {
            title: 'Share',
            items: [
              { id: 'link', label: 'Copy link', icon: <QuoteIcon /> },
              { id: 'email', label: 'Email' },
            ],
          },
        ]}
      />
      <p className="note">last action: {last}</p>
    </div>
  )
}

const COLUMNS = ['Name', 'Role', 'Region', 'Joined'].map((label) => ({
  id: label.toLowerCase(),
  label,
}))

export function Selection() {
  const [shown, setShown] = useState(['name', 'role'])
  return (
    <div>
      <Menu
        trigger="Columns"
        align="end"
        items={COLUMNS}
        selected={shown}
        onSelectionChange={setShown}
      />
      <p className="note">shown: {shown.join(', ')}</p>
    </div>
  )
}

const ORDERS = ['Newest', 'Oldest', 'Name', 'Region'].map((label) => ({
  id: label.toLowerCase(),
  label,
}))

export function SingleChoice() {
  const [order, setOrder] = useState('newest')
  return (
    <div>
      <Menu
        trigger="Order"
        items={ORDERS}
        selectionMode="single"
        selected={order}
        onSelectionChange={setOrder}
      />
      <p className="note">order: {order}</p>
    </div>
  )
}

const KEYS = (e: KeyboardEvent) =>
  e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')

/** The app owns the listener: a right-click in the box, or Shift+F10 or the
 *  context-menu key on a focused card, sets the point the menu opens at. */
export function Context() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const [last, setLast] = useState('none')
  return (
    <div>
      <div
        onContextMenu={(e) => {
          e.preventDefault()
          // The browser's own event after a key that opened it.
          if (!at) setAt({ x: e.clientX, y: e.clientY })
        }}
        onKeyDown={(e) => {
          if (!KEYS(e.nativeEvent) || e.target === e.currentTarget) return
          e.preventDefault()
          const r = (e.target as Element).getBoundingClientRect()
          setAt({ x: r.x + r.width / 2, y: r.y + r.height / 2 })
        }}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'start',
          gap: '0.5rem',
          blockSize: '10rem',
          padding: '0.75rem',
          border: '1px dashed var(--mc-line)',
          borderRadius: 'var(--mc-radius)',
        }}
      >
        {['Intake', 'Review', 'Archive'].map((name) => (
          <button
            key={name}
            type="button"
            className="mc-button mc-button-secondary"
          >
            {name}
          </button>
        ))}
      </div>
      <Menu
        label="Card"
        at={at}
        onClose={() => setAt(null)}
        onAction={setLast}
        items={[
          { id: 'open', label: 'Open' },
          { id: 'duplicate', label: 'Duplicate', icon: <PlusIcon /> },
          { id: 'delete', label: 'Delete', icon: <CloseIcon />, danger: true },
        ]}
      />
      <p className="note">
        Right-click in the box, or focus a card and press Shift+F10 or the
        context-menu key. last action: {last}
      </p>
    </div>
  )
}
