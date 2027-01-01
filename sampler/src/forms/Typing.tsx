import { useState } from 'react'
import {
  Button,
  ChatPane,
  Combobox,
  Field,
  Form,
  FormActions,
  Input,
  Label,
  SearchInput,
  SubmitButton,
  Textarea,
} from '@metacensus/library-ui'

const NAMES = ['Smith 2021', 'Okafor 2019', 'Lindqvist 2023']
const COPY = '  Smith 2021 '

/** Copies a string with whitespace at its ends, to paste into the fields. */
export function CopyButton() {
  return (
    <Button
      variant="secondary"
      onClick={() => void navigator.clipboard.writeText(COPY)}
    >
      Copy “{COPY}” (spaces at both ends)
    </Button>
  )
}

/** SearchInput with the old hints set back (before) or its defaults (after). */
export function Search({ after }: { after: boolean }) {
  const [text, setText] = useState('')
  return (
    <Field>
      <Label>{after ? 'After' : 'Before'}</Label>
      <SearchInput
        aria-label={after ? 'Search after' : 'Search before'}
        onChange={setText}
        {...(!after && {
          autoComplete: 'on',
          autoCorrect: 'on',
          autoCapitalize: 'sentences',
          spellCheck: true,
          enterKeyHint: 'enter',
        })}
      />
      <p className="note">{text === '' ? 'Nothing typed.' : `“${text}”`}</p>
    </Field>
  )
}

/** A native input, which keeps pasted spaces, beside the library's controls
 *  that trim them; a limited Input says when it cut a paste. */
export function PasteTargets() {
  const [raw, setRaw] = useState('')
  return (
    <div className="paste">
      <Field>
        <Label>Before: a native input</Label>
        <input
          className="mc-control"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
        <p className="note">Holds “{raw}”.</p>
      </Field>
      <Field>
        <Label>After: Input</Label>
        <Input />
      </Field>
      <Field>
        <Label>After: Input with maxLength 8</Label>
        <Input maxLength={8} />
      </Field>
      <SearchInput label="After: SearchInput" />
      <Field>
        <Label>After: Combobox</Label>
        <Combobox
          items={NAMES}
          itemKey={(n) => n}
          itemLabel={(n) => n}
          placeholder="Find a paper"
        />
      </Field>
    </div>
  )
}

/** Locked controls, disabled and read-only, the "before" column drawn as a
 *  live one. */
export function Locked({ after }: { after: boolean }) {
  const was = after ? undefined : 'was'
  const side = after ? 'After' : 'Before'
  return (
    <div className="paste">
      <Field>
        <Label>{side}: disabled</Label>
        <Input className={was} disabled defaultValue="Smith 2021" />
      </Field>
      <Field>
        <Label>{side}: read-only</Label>
        <Input className={was} readOnly defaultValue="Smith 2021" />
      </Field>
      <Field>
        <Label>{side}: disabled picks</Label>
        <Combobox
          multiple
          disabled
          className={was}
          items={NAMES}
          itemKey={(n) => n}
          itemLabel={(n) => n}
          defaultValue={NAMES.slice(0, 1)}
        />
      </Field>
    </div>
  )
}

/** A Form whose Fields speak once used, and whose reset clears them. */
export function Used() {
  return (
    <Form onSubmit={() => {}}>
      <Field messages={{ valueMissing: 'Enter a name.' }}>
        <Label>Name</Label>
        <Input name="name" required />
      </Field>
      <Field>
        <Label>Note</Label>
        <Textarea name="note" maxLength={80} />
      </Field>
      <FormActions
        action={
          <SubmitButton pendingLabel="Saving" doneLabel="Saved">
            Save
          </SubmitButton>
        }
        secondaryActions={
          <Button type="reset" variant="text">
            Reset
          </Button>
        }
      />
    </Form>
  )
}

/** Many picks: hold Backspace over typed text and it stops at the picks. */
export function Picks() {
  return (
    <Field>
      <Label>Papers</Label>
      <Combobox
        multiple
        items={NAMES}
        itemKey={(n) => n}
        itemLabel={(n) => n}
        defaultValue={NAMES.slice(0, 2)}
        placeholder="Add a paper"
      />
    </Field>
  )
}

/** A note sent by Cmd or Ctrl+Enter, counted as each one lands. */
export function Note() {
  const [sent, setSent] = useState(0)
  return (
    <Form
      onSubmit={() =>
        new Promise((done) => setTimeout(done, 800)).then(() =>
          setSent((n) => n + 1),
        )
      }
    >
      <Field description="Enter adds a line; Cmd or Ctrl+Enter sends.">
        <Label>Note</Label>
        <Textarea name="note" required />
      </Field>
      <FormActions
        action={
          <SubmitButton pendingLabel="Sending" doneLabel="Sent">
            Send
          </SubmitButton>
        }
        actionStatus={<span className="note">{sent} sent.</span>}
      />
    </Form>
  )
}

export function Caret() {
  return (
    <div className="pair">
      <Field>
        <Label>Before</Label>
        <Input className="was" defaultValue="Click here to see the caret" />
      </Field>
      <Field>
        <Label>After</Label>
        <Input defaultValue="Click here to see the caret" />
      </Field>
    </div>
  )
}

export function Autofill() {
  return (
    <form className="pair" onSubmit={(e) => e.preventDefault()}>
      <Field>
        <Label>Before</Label>
        <Input className="was" name="email" type="email" autoComplete="email" />
      </Field>
      <Field>
        <Label>After</Label>
        <Input name="email" type="email" autoComplete="email" />
      </Field>
    </form>
  )
}

export function Chat() {
  const [draft, setDraft] = useState('')
  return (
    <ChatPane
      title="Agent"
      suggestions={['Summarise this review', 'List the open questions']}
      onSuggest={setDraft}
      draft={draft}
      onDraftChange={setDraft}
      onSend={() => setDraft('')}
    >
      <p>
        Click a suggestion: the message box takes focus and starts two rows
        tall.
      </p>
    </ChatPane>
  )
}
