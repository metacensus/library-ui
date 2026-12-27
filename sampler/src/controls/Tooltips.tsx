import {
  CheckIcon,
  IconButton,
  PlusIcon,
  QuoteIcon,
  SlidersIcon,
} from '@metacensus/library-ui'

/** A toolbar of IconButtons, each with its shortcut: once one tooltip shows,
 *  moving along the row shows each next one at once. */
export function Toolbar() {
  return (
    <div role="toolbar" aria-label="Formatting" className="row">
      <IconButton icon={<PlusIcon />} label="Add a note" shortcut="N" />
      <IconButton icon={<QuoteIcon />} label="Quote" shortcut="Q" />
      <IconButton icon={<CheckIcon />} label="Mark as checked" shortcut="C" />
      <IconButton
        icon={<SlidersIcon />}
        label="Open the settings"
        shortcut="Control+,"
      />
    </div>
  )
}
