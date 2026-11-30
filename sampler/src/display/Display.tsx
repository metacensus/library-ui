import { useEffect, useState } from 'react'
import {
  Button,
  MetaCensusMark,
  useStill,
  useTheme,
  type Theme,
} from '@metacensus/library-ui'

const THEMES: Theme[] = ['system', 'light', 'dark']

export default function Display() {
  const { theme, setTheme } = useTheme()
  const { still, setStill } = useStill()
  const [classes, setClasses] = useState('')
  useEffect(
    () => setClasses(document.documentElement.className || '(none)'),
    [theme, still],
  )
  return (
    <div>
      <p>
        useTheme: <code>{theme}</code>, useStill: <code>{String(still)}</code>
      </p>
      <p>
        &lt;html&gt; class: <code>{classes}</code>
      </p>
      <div className="row">
        {THEMES.map((t) => (
          <Button
            key={t}
            variant={t === theme ? 'primary' : 'secondary'}
            onClick={() => setTheme(t)}
          >
            {t}
          </Button>
        ))}
        <Button variant="secondary" onClick={() => setStill(!still)}>
          {still ? 'Animate' : 'Stop animations'}
        </Button>
      </div>
      <div className="stage">
        <MetaCensusMark className="sampler-big" />
        <span className="spinner" aria-hidden />
      </div>
      <p className="note">
        On a dark theme the mark's halo ripples; the square turns until `still`.
      </p>
    </div>
  )
}
