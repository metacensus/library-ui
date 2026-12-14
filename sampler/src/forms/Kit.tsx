import { useEffect, useId, useRef, useState } from 'react'
import {
  Button,
  Checkbox,
  Field,
  FieldError,
  Input,
  Label,
  RadioGroup,
  CheckboxGroup,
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

export function Invalid() {
  return (
    <Field error="A name is required.">
      <Label>Name</Label>
      <Input />
    </Field>
  )
}

export function DescribedField() {
  return (
    <Field description="We reply here.">
      <Label>Email address</Label>
      <Input type="email" />
    </Field>
  )
}

export function DescribedInvalid() {
  return (
    <Field description="We reply here." error="Enter an email">
      <Label>Email address</Label>
      <Input type="email" />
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

export function LongCheck() {
  return (
    <div style={{ width: '12rem' }}>
      <Checkbox label="A label much longer than the narrow container it sits in, which wraps" />
    </div>
  )
}

export function Indeterminate() {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = true
  }, [])
  return <Checkbox ref={ref} label="Indeterminate" />
}

export function InvalidChoice() {
  return (
    <Field error="Accept the terms to go on.">
      <Checkbox label="Invalid" />
    </Field>
  )
}

export function DescribedCheck() {
  const note = useId()
  return (
    <div>
      <Checkbox label="Described" aria-describedby={note} />
      <p id={note} className="note">
        Sent at most once a month.
      </p>
    </div>
  )
}

export function Uncontrolled() {
  return (
    <RadioGroup
      label="Uncontrolled"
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
        label="Controlled"
        name="c"
        options={OPTIONS}
        value={value}
        onChange={setValue}
      />
      <p className="note">value: {value}</p>
    </div>
  )
}

export function Described() {
  return (
    <RadioGroup
      label="Described"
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

export function DisabledGroup() {
  return (
    <RadioGroup
      label="Disabled"
      name="x"
      options={OPTIONS}
      defaultValue="b"
      disabled
    />
  )
}

export function InvalidGroup() {
  return (
    <Field error="Choose one to go on.">
      <RadioGroup label="Invalid" name="i" options={OPTIONS} />
    </Field>
  )
}

/** A whole form in `.mc-form`: its fields 1rem apart, each label 0.375rem
 *  over its own control, and its actions the last row. */
export function Form() {
  return (
    <form className="mc-form" onSubmit={(e) => e.preventDefault()}>
      <Field>
        <Label>Name</Label>
        <Input autoComplete="name" />
      </Field>
      <Field description="We reply here.">
        <Label>Email address</Label>
        <Input type="email" autoComplete="email" />
      </Field>
      <Field>
        <Label>Message</Label>
        <Textarea rows={3} />
      </Field>
      <Checkbox label="Send me a copy" />
      <div className="mc-form-actions">
        <Button type="submit">Send message</Button>
        <Button variant="text" type="reset">
          Clear
        </Button>
      </div>
    </form>
  )
}

export function ErrorAlone() {
  return <FieldError>Something went wrong.</FieldError>
}

const BOXES = [
  { value: 'a', label: 'Option A' },
  { value: 'b', label: 'Option B' },
  { value: 'c', label: 'Option C' },
]

export function UncontrolledBoxes() {
  return (
    <CheckboxGroup
      label="Uncontrolled"
      name="bu"
      options={BOXES}
      defaultValue={['b']}
    />
  )
}

export function ControlledBoxes() {
  const [value, setValue] = useState<string[]>(['a', 'c'])
  return (
    <div>
      <CheckboxGroup
        label="Controlled"
        name="bc"
        options={BOXES}
        value={value}
        onChange={setValue}
      />
      <p className="note">value: [{value.join(', ')}]</p>
    </div>
  )
}

export function DescribedBoxes() {
  return (
    <CheckboxGroup
      label="Described"
      name="bd"
      options={[
        { value: 'a', label: 'Option A', description: 'The first choice.' },
        { value: 'b', label: 'Option B', description: 'The second choice.' },
        { value: 'c', label: 'Option C' },
      ]}
      defaultValue={['a']}
    />
  )
}

export function DisabledBoxes() {
  return (
    <CheckboxGroup
      label="Disabled"
      name="bx"
      options={BOXES}
      defaultValue={['b']}
      disabled
    />
  )
}

export function OneDisabledBox() {
  return (
    <CheckboxGroup
      label="One disabled"
      name="bo"
      options={[
        { value: 'a', label: 'Option A' },
        { value: 'b', label: 'Option B', disabled: true },
        { value: 'c', label: 'Option C' },
      ]}
    />
  )
}

export function InvalidBoxes() {
  return (
    <Field error="Choose at least one to go on.">
      <CheckboxGroup label="Invalid" name="bi" options={BOXES} />
    </Field>
  )
}
