import { Button, Field, Input, Label, StickyBar } from '@metacensus/library-ui'

const STEPS = ['Details', 'Evidence', 'Review', 'Approval', 'Notes', 'Done']
const FIELDS = Array.from({ length: 24 }, (_, i) => `Field ${i + 1}`)

/** Both bars around a long run of Fields, so the layout's floats rise above
 *  the bottom one. */
export default function StickyBars() {
  return (
    <div>
      <StickyBar>
        <nav
          aria-label="Steps"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem 1rem' }}
        >
          {STEPS.map((step) => (
            <Button key={step} variant="secondary">
              {step}
            </Button>
          ))}
        </nav>
      </StickyBar>
      <form>
        {FIELDS.map((label) => (
          <Field key={label}>
            <Label>{label}</Label>
            <Input />
          </Field>
        ))}
      </form>
      <StickyBar side="bottom">
        <Button variant="secondary">Back</Button>
        <Button variant="secondary">Save draft</Button>
        <Button>Next</Button>
      </StickyBar>
    </div>
  )
}
