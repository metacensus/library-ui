import { useState } from 'react'
import {
  CheckIcon,
  CloseIcon,
  IconButton,
  PlusIcon,
  QuoteIcon,
  SlidersIcon,
  Tooltip,
} from '@metacensus/library-ui'

export function Variants() {
  return (
    <div className="row">
      <IconButton icon={<QuoteIcon />} label="Cite this survey" />
      <IconButton icon={<CloseIcon />} label="Dismiss" variant="text" />
      <IconButton icon={<QuoteIcon />} label="Read the citation" href="#cite" />
    </div>
  )
}

/** A toggle, whose name stays as it is pressed. */
export function Check() {
  const [checked, setChecked] = useState(false)
  return (
    <IconButton
      icon={<CheckIcon />}
      label="Mark as checked"
      pressed={checked}
      onClick={() => setChecked(!checked)}
    />
  )
}

/** A toggle whose icon changes as it is pressed, blurring from one to the
 *  other; its name stays. */
export function Kept() {
  const [kept, setKept] = useState(false)
  return (
    <IconButton
      icon={<PlusIcon />}
      pressedIcon={<CheckIcon />}
      label="Keep in the reading list"
      pressed={kept}
      onClick={() => setKept(!kept)}
    />
  )
}

export function SettingsLink() {
  return (
    <Tooltip label="Open the settings">
      <a href="#settings">
        <SlidersIcon />
      </a>
    </Tooltip>
  )
}
