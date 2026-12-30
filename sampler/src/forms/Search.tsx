import { useState } from 'react'
import { SearchInput } from '@metacensus/library-ui'

const KIT = [
  'Field',
  'Label',
  'Input',
  'Textarea',
  'Select',
  'Checkbox',
  'Choice',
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

/** Results on their way: the search glyph turns to a spinner while a fetch is
 *  out, here 600 ms after each keystroke. */
export function Pending() {
  const [pending, setPending] = useState(false)
  return (
    <SearchInput
      label="Find a paper"
      pending={pending}
      onChange={() => {
        setPending(true)
        setTimeout(() => setPending(false), 600)
      }}
    />
  )
}
