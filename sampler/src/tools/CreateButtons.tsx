import { useState } from 'react'
import { Button, CreateButton, Dialog, Drawer } from '@metacensus/library-ui'

export default function CreateButtons() {
  const [dialog, setDialog] = useState(false)
  const [drawer, setDrawer] = useState(false)
  return (
    <div>
      <div className="row">
        <Button variant="secondary" onClick={() => setDrawer(true)}>
          Open a drawer
        </Button>
      </div>
      <p className="note">
        The button floats at the bottom-end corner and hides while a dialog or
        drawer is open.
      </p>
      <CreateButton label="New topic" onPress={() => setDialog(true)} />
      <Dialog title="New topic" open={dialog} onClose={() => setDialog(false)}>
        <p>Escape or a press on the backdrop closes it.</p>
      </Dialog>
      <Drawer title="A drawer" open={drawer} onClose={() => setDrawer(false)}>
        <p>Escape, the close button or a press on the backdrop closes it.</p>
      </Drawer>
    </div>
  )
}
