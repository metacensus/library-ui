import {
  DescriptionList,
  LoadingState,
  SegmentedControl,
} from '@metacensus/library-ui'
import type { Person } from './sample'

const SIZES = ['10', '25', '50']

export default function Settings({
  me,
  pageSize,
  setPageSize,
}: {
  me?: Person
  pageSize: number
  setPageSize: (size: number) => void
}) {
  return (
    <>
      <h1>Settings</h1>
      <SegmentedControl
        label="Rows per page"
        options={SIZES.map((size) => ({ value: size, label: size }))}
        value={String(pageSize)}
        onChange={(size) => setPageSize(Number(size))}
      />
      <h2>Signed in as</h2>
      {me ? (
        <DescriptionList
          items={[
            { label: 'Name', value: me.name },
            { label: 'Role', value: me.role },
          ]}
        />
      ) : (
        <LoadingState />
      )}
    </>
  )
}
