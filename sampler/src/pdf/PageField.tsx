import { PdfReader } from '@metacensus/library-ui/pdf'
import { papers } from './papers'
import { sourceOf } from './shared'

/** A three-page paper, for its toolbar's page field. */
export function PageField() {
  return (
    <div className="feel-reader">
      <PdfReader source={sourceOf(papers[0]!)} />
    </div>
  )
}
