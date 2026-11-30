import { useState } from 'react'
import { LogoArrowMorph } from '@metacensus/library-ui'

export default function Morph() {
  const [progress, setProgress] = useState(0.5)
  return (
    <div className="row">
      <LogoArrowMorph progress={progress} className="sampler-big" />
      <label>
        progress {progress.toFixed(2)}{' '}
        <input
          type="range"
          min={-0.5}
          max={1.5}
          step={0.01}
          value={progress}
          onChange={(e) => setProgress(Number(e.target.value))}
        />
      </label>
    </div>
  )
}
