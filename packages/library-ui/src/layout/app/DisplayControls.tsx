import { cn } from '../../ground/cn.js'
import { useStill, useTheme, type Theme } from '../../ground/app/display.js'
import { SlidersIcon } from '../../glyphs/icons/SlidersIcon.js'
import { Checkbox } from '../../input/form.js'
import { RadioGroup } from '../../input/RadioGroup.js'
import { Float } from '../../containers/app/Float.js'

const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** `DisplayControls`' choices in flow, for an app that places them; may be
 *  mounted beside it. */
export function DisplayChoices({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const { still, setStill } = useStill()
  return (
    <div className={cn('mc-display-choices', className)}>
      <RadioGroup
        label="Theme"
        options={THEME_OPTIONS}
        value={theme}
        onChange={setTheme}
      />
      <Checkbox
        label="Stop animations"
        checked={still}
        onChange={(e) => setStill(e.target.checked)}
      />
    </div>
  )
}

/** A round button fixed at the viewport's bottom-left corner. Pressing it
 *  grows the button into a panel with `DisplayChoices`. Pressing the button
 *  again, Escape, a press elsewhere or Tab out closes it. Render it once per
 *  page, from the layout; hydrate it alone. */
export function DisplayControls({ className }: { className?: string }) {
  return (
    <Float
      className={cn('mc-display', className)}
      label="Display"
      icon={<SlidersIcon />}
    >
      <DisplayChoices />
    </Float>
  )
}
