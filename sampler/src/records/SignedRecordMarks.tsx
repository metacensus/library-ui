import {
  ProtectionVerifierProvider,
  SignedRecordMark,
  type SignedRecordShape,
  type VerifyRecord,
} from '@metacensus/library-ui'

const key = { keyId: 'demo-key' }

/** A record a story shows, beside the words that name it. */
const RECORDS: {
  id: string
  words: string
  record: SignedRecordShape
}[] = [
  { id: 'unsigned', words: 'Unsigned', record: { content: {} } },
  {
    id: 'signed',
    words: 'Signed',
    record: { content: {}, userSignature: key },
  },
  {
    id: 'countersigned',
    words: 'Signed and countersigned',
    record: { content: {}, userSignature: key, institutionalSignature: key },
  },
  {
    id: 'removed',
    words: 'Removed',
    record: { removal: {}, userSignature: key },
  },
  {
    id: 'sealed',
    words: 'Sealed over a run',
    record: {
      seal: { institutionalSignature: key, content: { entries: [{}, {}] } },
    },
  },
  {
    id: 'uploaded',
    words: 'Sealed over an uploaded file',
    record: {
      seal: { institutionalSignature: key, content: { entries: [{}] } },
    },
  },
  {
    id: 'fails',
    words: 'Its check fails',
    record: { content: {}, userSignature: { keyId: 'unknown-key' } },
  },
  {
    id: 'waits',
    words: 'Its check never answers',
    record: { content: {}, userSignature: { keyId: 'slow-key' } },
  },
]

/** A stand-in for the app's check, deliberately independent of the element's
 *  own reading of a record: a known key verifies what the record
 *  claims, an unknown one is refused, and a slow one never answers. */
const verify: VerifyRecord = (record) => {
  const keyId = record.userSignature?.keyId
  if (keyId === 'unknown-key') return Promise.reject(new Error('unknown key'))
  if (keyId === 'slow-key') return new Promise(() => {})
  return Promise.resolve([
    ...(record.userSignature ? (['user-signature'] as const) : []),
    ...(record.institutionalSignature ? (['org-signature'] as const) : []),
    ...(record.seal?.institutionalSignature ? (['org-seal'] as const) : []),
  ])
}

/** The records in a list, each beside its words, under the stand-in check. */
export function Stories() {
  return (
    <ProtectionVerifierProvider verify={verify}>
      <ul className="stories">
        {RECORDS.map(({ id, words, record }) => (
          <li key={id} data-story={id}>
            <span className="mark">
              <SignedRecordMark record={record} readAs="demo.Record" />
            </span>
            <span>{words}</span>
          </li>
        ))}
      </ul>
    </ProtectionVerifierProvider>
  )
}

/** The same record with no provider above it. */
export function WithoutProvider() {
  return (
    <p className="line" data-story="no-provider">
      <SignedRecordMark
        record={{ content: {}, userSignature: key }}
        readAs="demo.Record"
      />
      <span>A signed record with no provider draws nothing.</span>
    </p>
  )
}
