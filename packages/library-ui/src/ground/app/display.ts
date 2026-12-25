import { useSyncExternalStore } from 'react'

/** `system` follows the OS; `light` and `dark` are the viewer's override. */
export type Theme = 'system' | 'light' | 'dark'

const THEME_KEY = 'mc-theme'
const MOTION_KEY = 'mc-motion'
/** Where a collapsible Rail keeps its choice, `collapsed` or none. Internal. */
export const RAIL_KEY = 'mc-rail'
const REDUCE = '(prefers-reduced-motion: reduce)'

/** Inline this in `<head>`, before first paint: it puts the stored theme on
 *  `<html>` as the `.light` or `.dark` class that tokens.css honours, and
 *  `.still` when animations are stopped, by the viewer or by the OS's
 *  `prefers-reduced-motion`, and `.full` when the viewer runs them against the
 *  OS's, which the CSS reads in place of the media query, and
 *  `.mc-rail-collapsed` when a collapsible Rail was last collapsed. It also sets
 *  `data-mc-input` on `<html>`, `pointer` on a press and `key` on a key other
 *  than a modifier alone: a clicked radio shows no ring, and after a key
 *  everything lands at once. */
export const displayScript = `var r=document.documentElement,g=function(k){try{return localStorage.getItem(k)}catch(e){}},t=g(${JSON.stringify(THEME_KEY)}),m=g(${JSON.stringify(MOTION_KEY)});if(t==="light"||t==="dark")r.classList.add(t);if(m==="still"||m!=="full"&&matchMedia(${JSON.stringify(REDUCE)}).matches)r.classList.add("still");else if(m==="full")r.classList.add("full");if(g(${JSON.stringify(RAIL_KEY)})==="collapsed")r.classList.add("mc-rail-collapsed");document.addEventListener("pointerdown",function(){r.dataset.mcInput="pointer"},true);document.addEventListener("keydown",function(e){if(!/^(Shift|Control|Alt|AltGraph|Meta|CapsLock|Fn|OS)$/.test(e.key))r.dataset.mcInput="key"},true)`

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Blocked storage: the choice lasts the page.
  }
}

// The classes on `<html>` are the truth: the head script set them from storage.
function read(): Theme {
  const classes = document.documentElement.classList
  return classes.contains('dark')
    ? 'dark'
    : classes.contains('light')
      ? 'light'
      : 'system'
}

function write(theme: Theme) {
  const root = document.documentElement
  root.classList.remove('light', 'dark')
  if (theme !== 'system') root.classList.add(theme)
  store(THEME_KEY, theme === 'system' ? null : theme)
  listeners.forEach((listener) => listener())
}

/** The viewer's theme and a setter. Renders `system` on the server. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => 'system' as Theme)
  return { theme, setTheme: write }
}

const readStill = () => document.documentElement.classList.contains('still')

function writeStill(still: boolean) {
  const reduce = matchMedia(REDUCE).matches
  const classes = document.documentElement.classList
  classes.toggle('still', still)
  classes.toggle('full', !still && reduce)
  // Only a choice against the OS's is kept.
  store(MOTION_KEY, still === reduce ? null : still ? 'still' : 'full')
  listeners.forEach((listener) => listener())
}

/** Whether animations are stopped, and a setter; `:root.still` is the same
 *  state for CSS. Renders `false` on the server. */
export function useStill() {
  const still = useSyncExternalStore(subscribe, readStill, () => false)
  return { still, setStill: writeStill }
}
