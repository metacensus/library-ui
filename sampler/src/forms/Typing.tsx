import { useState } from 'react'
import {
  Button,
  ChatPane,
  Combobox,
  Field,
  Input,
  Label,
  SearchInput,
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

/** A search whose caller sets the platform's old hints back, then the new defaults. */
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

/** A plain input, which keeps pasted spaces, beside the pickers that trim them. */
export function PasteTargets() {
  const [raw, setRaw] = useState('')
  return (
    <div className="paste">
      <Field>
        <Label>Before: a plain input</Label>
        <Input
          type="search"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
        <p className="note">Holds “{raw}”.</p>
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

export function Areas() {
  return (
    <div className="pair">
      <Field>
        <Label>Before</Label>
        <Textarea
          className="was"
          rows={3}
          defaultValue="Three rows to start."
        />
      </Field>
      <Field>
        <Label>After</Label>
        <Textarea rows={3} defaultValue="Three rows to start." />
      </Field>
    </div>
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
