import { useState } from 'react'
import {
  Button,
  CreateButton,
  Dialog,
  PageHeader,
} from '@metacensus/library-ui'

export default function CreateButtons() {
  const [dialog, setDialog] = useState(false)
  const [drawer, setDrawer] = useState(false)
  return (
    <div>
      <PageHeader
        level={2}
        title="Topics"
        description="Every topic under review."
        action={
          <CreateButton label="New topic" onPress={() => setDialog(true)} />
        }
      />
      <div className="row">
        <Button variant="secondary" onClick={() => setDrawer(true)}>
          Open a drawer
        </Button>
      </div>
      <p className="note">
        From 48rem of viewport it is the header's primary Button; below, it
        docks to the bottom-end corner, the plus alone, its words a Tooltip on
        keyboard focus and hover, and hides while a dialog or drawer is open.
      </p>
      <Dialog title="New topic" open={dialog} onClose={() => setDialog(false)}>
        <p>Escape or a press on the backdrop closes it.</p>
      </Dialog>
      <Dialog
        side="end"
        title="A drawer"
        open={drawer}
        onClose={() => setDrawer(false)}
      >
        <p>
          Escape or the close control closes it; the page behind stays live.
        </p>
      </Dialog>
    </div>
  )
}
