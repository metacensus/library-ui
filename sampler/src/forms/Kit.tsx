import { useState } from 'react'
import {
  Checkbox,
  Field,
  FieldError,
  Input,
  Label,
  RadioGroup,
  Select,
  Textarea,
} from '@metacensus/library-ui'

const OPTIONS = [
  { value: 'a', label: 'Option A' },
  { value: 'b', label: 'Option B' },
  { value: 'c', label: 'Option C' },
]

export function Plain() {
  return (
    <Field>
      <Label>Name</Label>
      <Input placeholder="Jane Doe" />
    </Field>
  )
}

/** The error sets aria-invalid and aria-describedby on the control. */
export function Invalid() {
  return (
    <Field error="A name is required.">
      <Label>Name</Label>
      <Input />
    </Field>
  )
}

export function Disabled() {
  return (
    <Field>
      <Label>Name</Label>
      <Input disabled value="Not editable" readOnly />
    </Field>
  )
}

export function Area() {
  return (
    <Field>
      <Label>Message</Label>
      <Textarea rows={3} />
    </Field>
  )
}

export function Choose() {
  return (
    <Field>
      <Label>Audience</Label>
      <Select defaultValue="b">
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  )
}

export function Checks() {
  return (
    <div>
      <Checkbox label="Unchecked" />
      <Checkbox label="Checked" defaultChecked />
      <Checkbox label="Disabled" disabled />
    </div>
  )
}

export function Uncontrolled() {
  return (
    <RadioGroup
      legend="Uncontrolled"
      name="u"
      options={OPTIONS}
      defaultValue="b"
    />
  )
}

export function Controlled() {
  const [value, setValue] = useState('c')
  return (
    <div>
      <RadioGroup
        legend="Controlled"
        name="c"
        options={OPTIONS}
        value={value}
        onChange={setValue}
      />
      <p className="note">value: {value}</p>
    </div>
  )
}

/** Options with and without a description mix in one group. */
export function Described() {
  return (
    <RadioGroup
      legend="Described"
      name="d"
      options={[
        { value: 'a', label: 'Option A', description: 'The first choice.' },
        { value: 'b', label: 'Option B', description: 'The second choice.' },
        { value: 'c', label: 'Option C' },
      ]}
      defaultValue="a"
    />
  )
}

export function ErrorAlone() {
  return <FieldError>Something went wrong.</FieldError>
}
