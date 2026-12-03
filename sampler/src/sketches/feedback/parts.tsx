// The proposed StatusLine and Toast, sketched. Notice is the library's own.
// Proposal only: nothing here is exported from library-ui.
import { Button } from '@metacensus/library-ui'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'

// ---------------------------------------------------------------- StatusLine

export type StatusTone = 'quiet' | 'busy' | 'done' | 'failed'

/**
 * The state of one thing on this page, in words, in place. It stays while it
 * is true. Progress is announced politely; a failure becomes an alert and
 * carries the action that fixes it.
 */
export function StatusLine({
  tone,
  children,
  action,
}: {
  tone: StatusTone
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="fb-status-line">
      {/* Mounted always: a live region announces only changes after it exists. */}
      <p className="fb-status" data-tone={tone} aria-live="polite">
        {tone !== 'failed' && children}
      </p>
      {tone === 'failed' && (
        <div role="alert" className="mc-notice fb-status-failed">
          <p>{children}</p>
          {action && <div className="row">{action}</div>}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Toast

export type ToastTone = 'info' | 'done' | 'failed'

export type ToastInput = {
  title: string
  body?: string
  tone?: ToastTone
  action?: { label: string; onAction: () => void }
}

type ToastItem = ToastInput & { id: number }

const ToastContext = createContext<(t: ToastInput) => void>(() => {})

/** Raise a toast: an event, said once, that goes away. */
export const useToast = () => useContext(ToastContext)

const LIFE = 6000
const LIFE_WITH_ACTION = 10000

/**
 * One region per app, at the corner. Toasts never take focus; hovering or
 * focusing the region pauses every timer, so nothing leaves while you read it.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const [paused, setPaused] = useState(false)
  const next = useRef(0)
  const notify = useCallback((t: ToastInput) => {
    next.current += 1
    const item = { ...t, id: next.current }
    setItems((all) => [...all.slice(-2), item])
  }, [])
  const dismiss = (id: number) =>
    setItems((all) => all.filter((t) => t.id !== id))
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <section
        className="fb-toasts"
        aria-label="Notifications"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(e) =>
          !e.currentTarget.contains(e.relatedTarget) && setPaused(false)
        }
      >
        <div role="status" aria-live="polite">
          <ol>
            {items.map((t) => (
              <Toast
                key={t.id}
                toast={t}
                paused={paused}
                onDismiss={() => dismiss(t.id)}
              />
            ))}
          </ol>
        </div>
      </section>
    </ToastContext.Provider>
  )
}

function Toast({
  toast,
  paused,
  onDismiss,
}: {
  toast: ToastItem
  paused: boolean
  onDismiss: () => void
}) {
  const life = toast.action ? LIFE_WITH_ACTION : LIFE
  const [left, setLeft] = useState(life)
  const dismissRef = useRef(onDismiss)
  dismissRef.current = onDismiss
  useEffect(() => {
    if (paused) return
    const start = Date.now()
    const timer = setInterval(() => {
      const remaining = left - (Date.now() - start)
      if (remaining <= 0) dismissRef.current()
      else setLeft(remaining)
    }, 100)
    return () => clearInterval(timer)
    // Restart only when pausing changes; `left` carries the time spent.
  }, [paused])
  return (
    <li className="fb-toast" data-tone={toast.tone ?? 'info'}>
      <div className="fb-toast-text">
        <p className="fb-toast-title">{toast.title}</p>
        {toast.body && <p>{toast.body}</p>}
      </div>
      <div className="fb-toast-actions">
        {toast.action && (
          <Button
            variant="secondary"
            onClick={() => {
              toast.action!.onAction()
              onDismiss()
            }}
          >
            {toast.action.label}
          </Button>
        )}
        <Button variant="text" aria-label="Dismiss" onClick={onDismiss}>
          ✕
        </Button>
      </div>
      <span
        className="fb-toast-clock"
        aria-hidden
        style={{ inlineSize: `${(left / life) * 100}%` }}
        data-paused={paused || undefined}
      />
    </li>
  )
}
