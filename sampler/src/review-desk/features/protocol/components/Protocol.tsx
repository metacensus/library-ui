import {
  Attribution,
  Button,
  Field,
  Label,
  ListDiff,
  Notice,
  Select,
  TextDiff,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import Screen from '../../../Screen'
import { FIELDS } from '../../../server/model'
import { protocolQuery } from '../data/protocol'
import './Protocol.css'
import Revise from './Revise'

const route = getRouteApi('/topics/$topic/protocol')

/** A topic's protocol: the current version, revised in place, who made
 *  each version, and any two compared. */
export default function Protocol() {
  const { topic } = route.useParams()
  const {
    data: { closed, versions },
  } = useSuspenseQuery(protocolQuery(topic))
  const [[chosenFrom, chosenTo], setChosen] = useState<
    [number | undefined, number | undefined]
  >([undefined, undefined])
  const [revising, setRevising] = useState(false)
  const reviseButton = useRef<HTMLButtonElement>(null)

  // An end not chosen follows the other: the version before To, the version
  // after From. With neither chosen, the last two: what the latest changed.
  const latest = versions.at(-1)
  const at = (version?: number) => versions.find((v) => v.version === version)
  const next = (version: number) =>
    versions.find((v) => v.version > version) ?? latest
  const before = (version: number) =>
    versions.filter((v) => v.version < version).at(-1) ?? at(version)
  const to =
    at(chosenTo) ?? (chosenFrom !== undefined ? next(chosenFrom) : latest)
  const from =
    at(chosenFrom) ??
    (chosenTo !== undefined ? before(chosenTo) : (versions.at(-2) ?? latest))

  return (
    <Screen id="protocol">
      <h2>Protocol</h2>
      {latest && (
        <>
          {revising && !closed ? (
            <Revise
              current={latest}
              onClose={() => {
                setRevising(false)
                requestAnimationFrame(() => reviseButton.current?.focus())
              }}
            />
          ) : (
            <section aria-labelledby="protocol-current">
              <h3 id="protocol-current">Version {latest.version}</h3>
              <h4>Methods</h4>
              <p>{latest.methods}</p>
              <h4>Inclusion criteria</h4>
              <ul>
                {latest.criteria.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <h4>Fields read from each paper</h4>
              <ul>
                {latest.fields.map((f) => (
                  <li key={f}>{FIELDS[f]}</li>
                ))}
              </ul>
              {closed ? (
                <Notice tone="info">
                  The topic has been signed off, so its protocol is closed: no
                  new version can be published.
                </Notice>
              ) : (
                <Button ref={reviseButton} onClick={() => setRevising(true)}>
                  Revise the protocol
                </Button>
              )}
            </section>
          )}
          <section>
            <h3>Versions</h3>
            <Attribution
              label="Who changed the protocol"
              steps={versions.map((v) => ({
                kind: v.version === 1 ? 'made' : 'changed',
                actor: { kind: 'person', name: v.who },
                at: v.at,
                verb: `Version ${v.version}`,
                value: v.note.replace(/\.$/, ''),
              }))}
            />
          </section>
          <section>
            <h3>Compare versions</h3>
            {versions.length > 1 && (
              <div className="review-desk-versions">
                {(['From version', 'To version'] as const).map((label, end) => (
                  <Field key={label}>
                    <Label>{label}</Label>
                    <Select
                      value={[from, to][end]!.version}
                      onChange={(event) => {
                        const version = Number(event.target.value)
                        setChosen(
                          end === 0
                            ? [version, chosenTo]
                            : [chosenFrom, version],
                        )
                      }}
                    >
                      {versions.map((v) => (
                        <option key={v.id} value={v.version}>
                          {v.version}
                        </option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </div>
            )}
            <h4>Methods</h4>
            <p>
              <TextDiff before={from!.methods} after={to!.methods} />
            </p>
            <h4>Inclusion criteria</h4>
            <ListDiff before={from!.criteria} after={to!.criteria} />
            <h4>Fields read from each paper</h4>
            <ListDiff
              before={from!.fields.map((f) => FIELDS[f])}
              after={to!.fields.map((f) => FIELDS[f])}
            />
          </section>
        </>
      )}
    </Screen>
  )
}
