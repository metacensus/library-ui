import { useEffect, useId, useRef, useState } from 'react'
import {
  Button,
  Checkbox,
  Choice,
  Field,
  FieldError,
  Form as FormKit,
  FormActions,
  Input,
  Label,
  Select,
  SubmitButton,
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

/** Grows as it fills, and counts against its limit at the hint's end. */
export function Counted() {
  return (
    <Field description="What the reviewer should know first.">
      <Label>Summary</Label>
      <Textarea
        rows={2}
        maxLength={120}
        defaultValue="The cohort is smaller than the abstract says."
      />
    </Field>
  )
}

/** Paste into it: the spaces at its ends go, and a paste past the limit says
 *  so in the hint row. */
export function Pasted() {
  return (
    <Field description="Copy the text, then paste it here: “  Smith 2021 ”.">
      <Label>Reference</Label>
      <Input maxLength={8} />
    </Field>
  )
}

/** Paste past its limit: the text is cut and the hint row says so. */
export function PastedPast() {
  return (
    <Field description="Copy the text, then paste it here.">
      <Label>Summary</Label>
      <Textarea rows={2} maxLength={8} />
    </Field>
  )
}

export function Optional() {
  return (
    <Field optional description="Shown beside your name.">
      <Label>Affiliation</Label>
      <Input />
    </Field>
  )
}

/** Checked as focus leaves once typed in, and again on each keystroke once
 *  invalid. */
export function Checked() {
  return (
    <Field
      description="The address we reply to."
      messages={{
        valueMissing: 'Enter an email address.',
        typeMismatch: 'Enter an email address, such as ana@example.org.',
      }}
    >
      <Label>Email address</Label>
      <Input type="email" required />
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
    <Choice label="Uncontrolled" name="u" options={OPTIONS} defaultValue="b" />
  )
}

export function Controlled() {
  const [value, setValue] = useState('c')
  return (
    <div>
      <Choice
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
    <Choice
      label="Described"
      name="d"
      hint="Each says what it means where it needs to."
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
    <Choice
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
    <Choice
      label="Invalid"
      name="i"
      options={OPTIONS}
      error="Choose one to go on."
    />
  )
}

const COUNTRIES = [
  'Brazil',
  'Denmark',
  'France',
  'Iceland',
  'Kenya',
  'Peru',
  'Portugal',
  'Senegal',
  'Spain',
  'Uruguay',
  'Viet Nam',
].map((name) => ({ value: name.toLowerCase(), label: name }))

/** Eleven options: the first seven and the checked one, the rest a press away. */
export function Long() {
  return (
    <Choice
      multiple
      label="Countries"
      name="countries"
      options={COUNTRIES}
      defaultValue={['uruguay']}
    />
  )
}

/** A whole Form: its Fields a gap between apart, each label a gap within
 *  over its own control, checked on leaving and on submit, and its actions
 *  the last row, the submit answering in place. */
export function Form() {
  return (
    <FormKit onSubmit={() => new Promise((done) => setTimeout(done, 900))}>
      <Field messages={{ valueMissing: 'Enter your name.' }}>
        <Label>Name</Label>
        <Input autoComplete="name" required />
      </Field>
      <Field
        description="We reply here."
        messages={{
          valueMissing: 'Enter an email address.',
          typeMismatch: 'Enter an email address, such as ana@example.org.',
        }}
      >
        <Label>Email address</Label>
        <Input type="email" autoComplete="email" required />
      </Field>
      <Field optional>
        <Label>Message</Label>
        <Textarea rows={3} maxLength={400} />
      </Field>
      <Checkbox label="Send me a copy" />
      <FormActions
        action={
          <SubmitButton pendingLabel="Sending message" doneLabel="Message sent">
            Send message
          </SubmitButton>
        }
        secondaryActions={
          <Button variant="text" type="reset">
            Clear
          </Button>
        }
      />
    </FormKit>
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
    <Choice
      multiple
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
      <Choice
        multiple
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

export function Counts() {
  return (
    <Choice
      multiple
      label="Stage"
      name="bn"
      options={[
        { value: 'scoping', label: 'Scoping', count: 2 },
        { value: 'voting', label: 'Voting', count: 3 },
        { value: 'published', label: 'Published', count: 40 },
      ]}
      defaultValue={['voting']}
    />
  )
}

export function InvalidBoxes() {
  return (
    <Choice
      multiple
      label="Invalid"
      name="bi"
      options={BOXES}
      error="Choose at least one to go on."
    />
  )
}
