import { useSyncExternalStore } from 'react'
import { cn } from '../../ground/cn.js'
import { useStill, useTheme, type Theme } from '../../ground/app/display.js'
import { SlidersIcon } from '../../glyphs/icons/SlidersIcon.js'
import { Choice } from '../../input/Choice.js'
import { Float } from '../../containers/app/Float.js'

const DARK = '(prefers-color-scheme: dark)'

/** What the OS's scheme is now, which `system` follows; light on the server. */
function useOsDark() {
  return useSyncExternalStore(
    (listener) => {
      const query = matchMedia(DARK)
      query.addEventListener('change', listener)
      return () => query.removeEventListener('change', listener)
    },
    () => matchMedia(DARK).matches,
    () => false,
  )
}

type DocumentWithTransitions = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> }
}

/** Sets `theme`, crossfading the whole page where a pointer chose it and the
 *  browser runs view transitions; after a key it changes at once. */
function crossfade(setTheme: (theme: Theme) => void, theme: Theme) {
  const root = document.documentElement
  const doc = document as DocumentWithTransitions
  if (root.dataset.mcInput !== 'pointer' || !doc.startViewTransition)
    return setTheme(theme)
  root.classList.add('mc-theme-fading')
  doc
    .startViewTransition(() => setTheme(theme))
    .finished.finally(() => root.classList.remove('mc-theme-fading'))
}

/** `DisplayControls`' choices in flow, for an app that places them; may be
 *  mounted beside it. Theme is System, Light or Dark, System naming the
 *  scheme it follows now; Motion is Full or Reduced, as the OS names it. */
export function DisplayChoices({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const { still, setStill } = useStill()
  const dark = useOsDark()
  return (
    <div className={cn('mc-display-choices', className)}>
      <Choice
        look="segments"
        label="Theme"
        options={[
          { value: 'system', label: `System (${dark ? 'dark' : 'light'})` },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
        value={theme}
        onChange={(to) => crossfade(setTheme, to)}
      />
      <Choice
        look="segments"
        label="Motion"
        options={[
          { value: 'full', label: 'Full' },
          { value: 'reduced', label: 'Reduced' },
        ]}
        value={still ? 'reduced' : 'full'}
        onChange={(to) => setStill(to === 'reduced')}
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
