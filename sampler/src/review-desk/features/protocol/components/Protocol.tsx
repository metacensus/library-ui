import {
  Attribution,
  Field,
  Label,
  ListDiff,
  Select,
  TextDiff,
} from '@metacensus/library-ui'
import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi } from '@tanstack/react-router'
import { useState } from 'react'
import Screen from '../../../Screen'
import { protocolQuery } from '../data/protocol'
import './Protocol.css'
import Revise from './Revise'

const route = getRouteApi('/topics/$topic/protocol')

export default function Protocol() {
  const { topic } = route.useParams()
  const { data: versions } = useSuspenseQuery(protocolQuery(topic))
  const [chosen, setChosen] = useState<(number | undefined)[]>([])

  // Until chosen, the last two: what the latest version changed.
  const latest = versions.at(-1)
  const at = (version?: number) => versions.find((v) => v.version === version)
  const to = at(chosen[1]) ?? latest
  const from = at(chosen[0]) ?? versions.at(-2) ?? latest

  return (
    <Screen id="protocol">
      <h2>Protocol</h2>
      {latest && (
        <>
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
                      onChange={(event) =>
                        setChosen(
                          Object.assign([], chosen, {
                            [end]: Number(event.target.value),
                          }),
                        )
                      }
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
          </section>
          <Revise current={latest} />
        </>
      )}
    </Screen>
  )
}
