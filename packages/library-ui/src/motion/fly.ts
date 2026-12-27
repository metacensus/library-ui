/** For each element whose `.mc-lift` a flight added, what removes the class
 *  once its lift settles; a new flight takes it over. */
const settling = new WeakMap<HTMLElement, () => void>()

/** Flies `element` from `from`, its box before it moved, to where it is now,
 *  along an arc: x eases in and out while y eases out. Call it after the
 *  element has moved in the DOM, with React's state change under `flushSync`.
 *  `lift` raises it for the flight, as `.mc-lift[data-lifted]` does. Under
 *  reduced motion it fades in where it landed; after a key press it lands at
 *  once. Resolves when it has landed. */
export async function fly(
  element: HTMLElement,
  from: DOMRectReadOnly,
  { lift = false }: { lift?: boolean } = {},
): Promise<void> {
  const style = getComputedStyle(element)
  const token = (name: string) => style.getPropertyValue(name).trim()
  const number = (name: string) => {
    const value = parseFloat(token(name))
    return Number.isNaN(value) ? 1 : value
  }
  const pace = number('--mc-pace')
  if (pace === 0) return
  const time = token('--mc-duration-move')
  const duration =
    (parseFloat(time) || 250) * (time.endsWith('ms') ? 1 : 1000) * pace
  const easeOut = token('--mc-ease-out') || 'ease-out'
  const easeInOut = token('--mc-ease-in-out') || 'ease-in-out'

  if (number('--mc-move') === 0) {
    await element
      .animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: easeOut })
      // eslint-disable-next-line no-restricted-syntax -- an interrupted fade leaves the element where it is, which is the end state
      .finished.catch(() => {})
    return
  }

  const to = element.getBoundingClientRect()
  const dx = Math.round(from.left - to.left)
  const dy = Math.round(from.top - to.top)
  if (!dx && !dy) return

  const lifting = lift && !element.hasAttribute('data-lifted')
  const owned = settling.has(element)
  const marked = lifting && (owned || !element.classList.contains('mc-lift'))
  if (lifting) {
    settling.get(element)?.()
    element.classList.add('mc-lift')
    element.setAttribute('data-lifted', '')
  }
  const flight = [
    element.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], {
      duration,
      easing: easeInOut,
    }),
    element.animate(
      [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
      { duration, easing: easeOut, composite: 'add' },
    ),
  ]
  await Promise.allSettled(flight.map((animation) => animation.finished))
  if (lifting) {
    element.removeAttribute('data-lifted')
    // The class it added goes once the lift has settled, unless a later
    // flight has lifted it again.
    if (marked) {
      const stop = () => {
        element.removeEventListener('transitionend', settled)
        element.removeEventListener('transitioncancel', settled)
        settling.delete(element)
      }
      const settled = (event: TransitionEvent) => {
        if (event.target !== element || event.propertyName !== 'scale') return
        if (element.hasAttribute('data-lifted')) return
        stop()
        element.classList.remove('mc-lift')
      }
      element.addEventListener('transitionend', settled)
      element.addEventListener('transitioncancel', settled)
      settling.set(element, stop)
    }
  }
}
