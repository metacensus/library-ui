import { useState } from 'react'
import { Button } from '../../../input/Button.js'
import { IconButton } from '../../../input/app/IconButton.js'
import { SearchInput } from '../../../input/app/SearchInput.js'
import { Input } from '../../../input/form.js'
import { ChevronLeftIcon } from '../../../glyphs/icons/ChevronLeftIcon.js'
import { ChevronRightIcon } from '../../../glyphs/icons/ChevronRightIcon.js'
import { MinusIcon } from '../../../glyphs/icons/MinusIcon.js'
import { PlusIcon } from '../../../glyphs/icons/PlusIcon.js'

const findName = 'Find in this paper'

/** Zoom, as a multiple of fit width. */
const zooms = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4]
export const within = (zoom: number) =>
  Math.min(zooms.at(-1)!, Math.max(zooms[0]!, zoom))

export function Toolbar({
  page,
  pages,
  zoom,
  onPage,
  onZoom,
  query,
  onQuery,
  onStep,
  count,
}: {
  page: number
  pages: number
  zoom: number
  onPage: (page: number) => void
  onZoom: (zoom: number) => void
  query: string
  onQuery: (query: string) => void
  /** To the next match, 1, or the previous, -1. */
  onStep: (by: number) => void
  /** "3 of 12", "No matches", or why nothing can match. */
  count: string
}) {
  const [typed, setTyped] = useState<string>()
  const go = () => {
    const asked = Math.round(Number(typed))
    if (asked) onPage(asked)
    setTyped(undefined)
  }
  return (
    <div className="mc-pdf-toolbar">
      <IconButton
        label="Previous page"
        icon={<ChevronLeftIcon />}
        onClick={() => onPage(page - 1)}
      />
      <IconButton
        label="Next page"
        icon={<ChevronRightIcon />}
        onClick={() => onPage(page + 1)}
      />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          go()
        }}
      >
        <Input
          aria-label="Page"
          inputMode="numeric"
          value={typed ?? page}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={go}
        />{' '}
        of {pages}
      </form>
      <IconButton
        label="Zoom out"
        icon={<MinusIcon />}
        onClick={() =>
          onZoom(
            [...zooms].reverse().find((z) => z < zoom - 0.001) ?? zooms[0]!,
          )
        }
      />
      <output aria-label="Zoom">{Math.round(zoom * 100)}%</output>
      <IconButton
        label="Zoom in"
        icon={<PlusIcon />}
        onClick={() =>
          onZoom(zooms.find((z) => z > zoom + 0.001) ?? zooms.at(-1)!)
        }
      />
      <Button variant="secondary" onClick={() => onZoom(1)}>
        Fit width
      </Button>
      <div className="mc-pdf-find">
        <SearchInput
          aria-label={findName}
          placeholder={findName}
          value={query}
          onChange={onQuery}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            event.preventDefault()
            onStep(event.shiftKey ? -1 : 1)
          }}
        />
        <span aria-live="polite">{count}</span>
      </div>
    </div>
  )
}
