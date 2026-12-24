import { Preview } from '@metacensus/library-ui'

/** A Preview round a button, whose press is its own. */
export function Previews() {
  return (
    <Preview details={<p>Counts are drawn from the public tables.</p>}>
      <button type="button">Show the counts</button>
    </Preview>
  )
}
