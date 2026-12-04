/** A label that keeps its width when its weight changes; `.mc-steady::after` reserves the bold width. Internal. */
export function SteadyText({ children }: { children: string }) {
  return (
    <span className="mc-steady" data-label={children}>
      {children}
    </span>
  )
}
