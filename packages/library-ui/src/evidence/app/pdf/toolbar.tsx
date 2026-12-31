import { useRef, useState } from 'react'
import { Button } from '../../../input/Button.js'
import { IconButton } from '../../../input/app/IconButton.js'
import { SearchInput } from '../../../input/app/SearchInput.js'
import { Input } from '../../../input/form.js'
import { useOverlay } from '../../../ground/app/overlay.js'
import { formatCount } from '../../../ground/count.js'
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
  widest,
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
  /** The widest `count` takes over the matches found, "12 of 12", whose
   *  width it holds. */
  widest: string
}) {
  const [typed, setTyped] = useState<string>()
  const go = () => {
    const asked = Math.round(Number(typed))
    if (asked) onPage(asked)
    setTyped(undefined)
  }
  // Escape puts back the page shown while the field holds a typed number, and
  // otherwise passes on.
  const [focused, setFocused] = useState(false)
  useOverlay('field', focused && typed !== undefined, {
    close: () => setTyped(undefined),
  })
  // WebKit collapses the selection made on focus as the focusing click ends,
  // so that click's mouseup is held.
  const focusing = useRef(false)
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
          enterKeyHint="go"
          value={typed ?? page}
          onChange={(event) => setTyped(event.target.value)}
          onMouseDown={(event) => {
            focusing.current = document.activeElement !== event.currentTarget
          }}
          onMouseUp={(event) => {
            if (focusing.current) event.preventDefault()
            focusing.current = false
          }}
          onFocus={(event) => {
            setFocused(true)
            event.currentTarget.select()
          }}
          onBlur={() => {
            setFocused(false)
            go()
          }}
        />{' '}
        of {formatCount(pages)}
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
        <span
          aria-live="polite"
          className="mc-pdf-find-count"
          data-widest={widest}
        >
          {count}
        </span>
      </div>
    </div>
  )
}
