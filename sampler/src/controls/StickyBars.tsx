import {
  Button,
  Field,
  Input,
  Label,
  StatusLine,
  StickyBar,
} from '@metacensus/library-ui'

const STEPS = ['Details', 'Evidence', 'Review', 'Approval', 'Notes', 'Done']
const FIELDS = Array.from({ length: 24 }, (_, i) => `Field ${i + 1}`)

/** A top bar of steps. */
export function Steps() {
  return (
    <StickyBar>
      <nav aria-label="Steps">
        {STEPS.map((step) => (
          <Button key={step} variant="secondary">
            {step}
          </Button>
        ))}
      </nav>
    </StickyBar>
  )
}

/** Both bars around a form taller than the viewport: its steps at the top,
 *  its action row at the bottom, which the layout's floats rise above. */
export default function StickyBars() {
  return (
    <div>
      <Steps />
      <form>
        {FIELDS.map((label) => (
          <Field key={label}>
            <Label>{label}</Label>
            <Input />
          </Field>
        ))}
      </form>
      <StickyBar
        side="bottom"
        destructiveAction={
          <Button variant="secondary" danger>
            Discard
          </Button>
        }
        secondaryActions={
          <>
            <Button variant="text">Back</Button>
            <Button variant="secondary">Save draft</Button>
          </>
        }
        actionStatus={
          <StatusLine state="done">Saved 2 minutes ago.</StatusLine>
        }
        action={<Button>Next</Button>}
      />
    </div>
  )
}
