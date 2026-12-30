import { useState } from 'react'
import { Combobox, Field, Label } from '@metacensus/library-ui'

type Country = { code: string; name: string; region: string }

const COUNTRIES: Country[] = [
  { code: 'BR', name: 'Brazil', region: 'Americas' },
  { code: 'CW', name: 'Curaçao', region: 'Americas' },
  { code: 'PE', name: 'Peru', region: 'Americas' },
  { code: 'CI', name: 'Côte d’Ivoire', region: 'Africa' },
  { code: 'KE', name: 'Kenya', region: 'Africa' },
  { code: 'RE', name: 'Réunion', region: 'Africa' },
  { code: 'DK', name: 'Denmark', region: 'Europe' },
  { code: 'FR', name: 'France', region: 'Europe' },
  { code: 'IS', name: 'Iceland', region: 'Europe' },
]

const byCountry = {
  itemKey: (c: Country) => c.code,
  itemLabel: (c: Country) => c.name,
}

/** In a Field with a description, the picked code shown below. */
export function Described() {
  const [picked, setPicked] = useState<string | null>('FR')
  return (
    <div>
      <Field description="Type “cote” or “reu”: accents and case need not match.">
        <Label>Country</Label>
        <Combobox
          items={COUNTRIES}
          {...byCountry}
          value={picked}
          onChange={setPicked}
          name="country"
        />
      </Field>
      <p className="note">value: {picked ?? 'none'}</p>
    </div>
  )
}

const REGIONS = [...new Set(COUNTRIES.map((c) => c.region))].map((title) => ({
  title,
  items: COUNTRIES.filter((c) => c.region === title),
}))

export function Sectioned() {
  return (
    <Field>
      <Label>Country, by region</Label>
      <Combobox sections={REGIONS} {...byCountry} openOn="focus" />
    </Field>
  )
}

/** Matches come from elsewhere, here names that begin with the text, so the
 *  Combobox does not filter them again. */
export function Fetched() {
  const [text, setText] = useState('')
  const matches = COUNTRIES.filter((c) =>
    c.name.toLowerCase().startsWith(text.trim().toLowerCase()),
  )
  return (
    <Field description="Matches are names that begin with the text.">
      <Label>Country</Label>
      <Combobox
        items={matches}
        {...byCountry}
        filter={false}
        inputValue={text}
        onInputChange={setText}
        renderItem={(c) => (
          <span>
            {c.name} <span className="note">{c.code}</span>
          </span>
        )}
      />
    </Field>
  )
}

export function NoMatches() {
  return (
    <Field>
      <Label>Country</Label>
      <Combobox
        items={[]}
        {...byCountry}
        openOn="focus"
        emptyLabel="No country matches"
      />
    </Field>
  )
}

export function Invalid() {
  return (
    <Field error="Pick the country the survey ran in.">
      <Label>Country</Label>
      <Combobox items={COUNTRIES} {...byCountry} />
    </Field>
  )
}

export function Disabled() {
  return (
    <Field>
      <Label>Country</Label>
      <Combobox items={COUNTRIES} {...byCountry} defaultValue="KE" disabled />
    </Field>
  )
}

/** Many picks, each a chip before the input; Backspace takes the last. */
export function Many() {
  const [picked, setPicked] = useState<string[]>(['DK'])
  return (
    <div>
      <Field description="Pick as many as the survey ran in.">
        <Label>Countries</Label>
        <Combobox
          multiple
          items={COUNTRIES}
          {...byCountry}
          value={picked}
          onChange={setPicked}
          name="countries"
          placeholder="Add a country"
        />
      </Field>
      <p className="note">value: [{picked.join(', ')}]</p>
    </div>
  )
}

/** Matches on their way: the list says so in place of "No matches". */
export function Searching() {
  return (
    <Field>
      <Label>Country</Label>
      <Combobox items={[]} {...byCountry} openOn="focus" loading />
    </Field>
  )
}

/** The fetch failed: said under the input, with a retry beside it that
 *  fetches again. */
export function Failed() {
  const [tries, setTries] = useState(0)
  return (
    <div>
      <Field>
        <Label>Country</Label>
        <Combobox
          items={[]}
          {...byCountry}
          openOn="focus"
          loadError="The countries did not load."
          onRetry={() => setTries((n) => n + 1)}
        />
      </Field>
      <p className="note">retries: {tries}</p>
    </div>
  )
}
