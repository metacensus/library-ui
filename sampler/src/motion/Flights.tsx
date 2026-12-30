import { useRef, useState, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button, fly } from '@metacensus/library-ui'

type Shelf = 'unread' | 'read'

const PAPERS = ['Trial A', 'Cohort B', 'Registry C']

/** Two lists, and the papers on each; `move` sends one to the other list and
 *  flies it there from where it was. */
function useShelves() {
  const [shelf, setShelf] = useState<Record<string, Shelf>>(
    Object.fromEntries(PAPERS.map((paper) => [paper, 'unread'])),
  )
  const cards = useRef(new Map<string, HTMLElement>())
  const card = (paper: string) => (el: HTMLElement | null) => {
    if (el) cards.current.set(paper, el)
  }
  const move = (paper: string, from: DOMRectReadOnly, to: Shelf) => {
    flushSync(() => setShelf((shelf) => ({ ...shelf, [paper]: to })))
    return fly(cards.current.get(paper)!, from, { lift: true })
  }
  return { shelf, card, cards, move }
}

const other = (shelf: Shelf): Shelf => (shelf === 'read' ? 'unread' : 'read')

/** Each paper's Move button flies it to the other list. */
export function Move() {
  const { shelf, card, cards, move } = useShelves()
  return (
    <div className="shelves">
      {(['unread', 'read'] as const).map((list) => (
        <section key={list} aria-label={list === 'read' ? 'Read' : 'To read'}>
          <h4>{list === 'read' ? 'Read' : 'To read'}</h4>
          <ul>
            {PAPERS.filter((paper) => shelf[paper] === list).map((paper) => (
              <li key={paper} ref={card(paper)} className="shelf-card">
                {paper}
                <Button
                  variant="text"
                  size="compact"
                  onClick={() =>
                    move(
                      paper,
                      cards.current.get(paper)!.getBoundingClientRect(),
                      other(list),
                    )
                  }
                >
                  Move
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** A paper dragged by the pointer is lifted while in the air, and lands on
 *  the list it is dropped over. */
export function Drag() {
  const { shelf, card, move } = useShelves()
  const lists = useRef(new Map<Shelf, HTMLElement>())
  const drag = useRef<{ x: number; y: number } | null>(null)

  const down = (event: PointerEvent<HTMLElement>) => {
    const el = event.currentTarget
    el.setPointerCapture(event.pointerId)
    el.classList.add('mc-lift')
    el.setAttribute('data-lifted', '')
    drag.current = { x: event.clientX, y: event.clientY }
  }
  const motion = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return
    const { x, y } = drag.current
    event.currentTarget.style.translate = `${Math.round(event.clientX - x)}px ${Math.round(event.clientY - y)}px`
  }
  const up = (paper: string) => (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return
    drag.current = null
    const el = event.currentTarget
    const from = el.getBoundingClientRect()
    el.style.translate = ''
    const over =
      [...lists.current].find(([, list]) => {
        const box = list.getBoundingClientRect()
        return event.clientX >= box.left && event.clientX <= box.right
      })?.[0] ?? shelf[paper]!
    void move(paper, from, over).then(() => {
      for (const lifted of document.querySelectorAll('.shelves [data-lifted]'))
        lifted.removeAttribute('data-lifted')
    })
  }

  return (
    <div className="shelves">
      {(['unread', 'read'] as const).map((list) => (
        <section
          key={list}
          aria-label={list === 'read' ? 'Read' : 'To read'}
          ref={(el) => {
            if (el) lists.current.set(list, el)
          }}
        >
          <h4>{list === 'read' ? 'Read' : 'To read'}</h4>
          <ul>
            {PAPERS.filter((paper) => shelf[paper] === list).map((paper) => (
              <li
                key={paper}
                ref={card(paper)}
                className="shelf-card mc-lift draggable"
                onPointerDown={down}
                onPointerMove={motion}
                onPointerUp={up(paper)}
              >
                {paper}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
