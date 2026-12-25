import { useState } from 'react'
import { Menu } from '@metacensus/library-ui'

export function Actions() {
  const [last, setLast] = useState('none')
  return (
    <div>
      <Menu
        trigger="Actions"
        onAction={setLast}
        items={[
          { id: 'rename', label: 'Rename' },
          { id: 'duplicate', label: 'Duplicate' },
          { id: 'archive', label: 'Archive', disabled: true },
          {
            title: 'Share',
            items: [
              { id: 'link', label: 'Copy link' },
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
