import { useState } from 'react'
import { SearchInput } from '@metacensus/library-ui'

const KIT = [
  'Field',
  'Label',
  'Input',
  'Textarea',
  'Select',
  'Checkbox',
  'RadioGroup',
  'CheckboxGroup',
  'FieldError',
  'SearchInput',
]

/** Narrows the form kit's names as you type. */
export function Filter() {
  const [query, setQuery] = useState('')
  const shown = KIT.filter((name) =>
    name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div>
      <SearchInput label="Filter" onChange={setQuery} />
      <p className="note">{shown.join(', ') || 'No match.'}</p>
    </div>
  )
}

export function Named() {
  const [value, setValue] = useState('Input')
  return (
    <div>
      <SearchInput aria-label="Filter rows" value={value} onChange={setValue} />
      <p className="note">value: {value}</p>
    </div>
  )
}
