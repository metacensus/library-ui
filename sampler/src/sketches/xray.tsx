import { createContext, useContext, type ReactNode } from 'react'

// ---------------------------------------------------------------- X-ray

export const XrayContext = createContext(false)

/** Names the element it wraps, and why it was picked, when x-ray is on. */
export function Named({
  name,
  why,
  keys,
  children,
}: {
  name: string
  why: string
  keys: string
  children: ReactNode
}) {
  const on = useContext(XrayContext)
  return (
    <div className="ch-named" data-xray={on || undefined}>
      {on && (
        <p className="ch-tag" aria-hidden>
          <strong>{name}</strong> · {why}
          <span>Keys: {keys}</span>
        </p>
      )}
      {children}
    </div>
  )
}
