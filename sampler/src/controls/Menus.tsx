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

export function Context() {
  const [last, setLast] = useState('none')
  return (
    <div>
      <Menu
        label="Card"
        onAction={setLast}
        items={[
          { id: 'open', label: 'Open' },
          { id: 'duplicate', label: 'Duplicate', icon: <PlusIcon /> },
          { id: 'delete', label: 'Delete', icon: <CloseIcon />, danger: true },
        ]}
        context={
          <div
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
        }
      />
      <p className="note">
        Right-click in the box, or focus a card and press Shift+F10 or the
        context-menu key. last action: {last}
      </p>
    </div>
  )
}
