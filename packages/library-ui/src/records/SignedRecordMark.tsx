import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { ProtectionMark, type Protection } from './ProtectionMark.js'

type SignatureShape = { keyId: string }

/** The fields of a signed or sealed record that carry its form and
 *  signatures, as the app's records have them. */
export type SignedRecordShape = {
  content?: object | undefined
  interpretation?: { contentType: string } | undefined
  userSignature?: SignatureShape | undefined
  institutionalSignature?: SignatureShape | undefined
  removal?: object | undefined
  seal?:
    | {
        institutionalSignature?: SignatureShape | undefined
        content?: { entries: readonly object[] } | undefined
      }
    | undefined
}

/** Checks a record's signatures and answers with the protections that hold:
 *  `readAs` is the message type its signer signed it as, and a signature over
 *  any other protects nothing. It rejects when it cannot decide. */
export type VerifyRecord = (
  record: SignedRecordShape,
  readAs: string,
) => Promise<readonly Protection[]>

const Verifier = createContext<VerifyRecord | undefined>(undefined)

/** Gives every `SignedRecordMark` below it the function that checks a record.
 *  The app implements the check, its keys and trust anchors included, and sets
 *  it once at its root. */
export function ProtectionVerifierProvider({
  verify,
  children,
}: {
  verify: VerifyRecord
  children: ReactNode
}) {
  return <Verifier.Provider value={verify}>{children}</Verifier.Provider>
}

/** Whether a record's seal is over one uploaded file: a sealed set holding
 *  exactly one entry is the file, and more are a run's records. */
const sealsUpload = (record: SignedRecordShape) =>
  record.seal?.content?.entries.length === 1

/** What a record claims, from its fields alone: a user signature, an
 *  organization's countersignature, and an organization's seal. A removed
 *  record claims nothing. */
export function claimsOf(record: SignedRecordShape): Protection[] {
  if (record.removal) return []
  return [
    ...(record.userSignature ? (['user-signature'] as const) : []),
    ...(record.institutionalSignature ? (['org-signature'] as const) : []),
    ...(record.seal?.institutionalSignature ? (['org-seal'] as const) : []),
  ]
}

type Checked = {
  record: SignedRecordShape
  readAs: string
  protections: readonly Protection[]
}

type SignedRecordMarkProps = Omit<
  ComponentProps<typeof ProtectionMark>,
  'protections'
> & {
  record: SignedRecordShape
  /** The message type its signer signed it as. */
  readAs: string
}

/** A saved record's protection, drawn through `ProtectionMark` from what the
 *  verifier from `ProtectionVerifierProvider` returns for it. A record that
 *  claims no signature is not checked. Nothing draws while the check runs,
 *  when it fails or throws, or with no provider; an anchored record, whose
 *  form its fields do not carry, draws as signed. A seal whose set holds one
 *  entry draws as sealed when uploaded, more as sealed when the run finished.
 *  Pass a stable `record`, as
 *  from a query cache, and a stable `verify`: a fresh object re-runs the check
 *  and blanks the mark until it answers. */
export function SignedRecordMark({
  record,
  readAs,
  ...props
}: SignedRecordMarkProps) {
  const verify = useContext(Verifier)
  const [checked, setChecked] = useState<Checked>()
  const claims = claimsOf(record).length > 0
  useEffect(() => {
    if (!verify || !claims) return
    let current = true
    new Promise<readonly Protection[]>((resolve) =>
      resolve(verify(record, readAs)),
    ).then(
      (protections) => {
        if (current) setChecked({ record, readAs, protections })
      },
      () => {},
    )
    return () => {
      current = false
    }
  }, [verify, claims, record, readAs])
  if (!verify || !claims) return null
  if (checked?.record !== record || checked.readAs !== readAs) return null
  return (
    <ProtectionMark
      protections={checked.protections}
      upload={sealsUpload(record)}
      {...props}
    />
  )
}
