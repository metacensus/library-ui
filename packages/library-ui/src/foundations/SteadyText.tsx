/** A label whose weight changes keeps its width. It renders `children` once,
 *  and a hidden bold copy (`.mc-steady::after`, drawn from `data-label`)
 *  reserves the bold width whether or not the label is bold. The copy has an
 *  empty accessible name and is not selectable, so a screen reader reads the
 *  label once and a copied selection holds it once. Internal: elements use it,
 *  consumers do not. */
export function SteadyText({ children }: { children: string }) {
  return (
    <span className="mc-steady" data-label={children}>
      {children}
    </span>
  )
}
