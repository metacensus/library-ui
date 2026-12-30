import {
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useFilter } from 'react-aria-components/Autocomplete'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'
import { cn } from '../../ground/cn.js'
import type { LinkProps } from '../../ground/link.js'
import { usePressableStyle } from '../../ground/app/pressable.js'

/** What a node's row is drawn in. */
export type TreeNodeState = {
  level: number
  expanded: boolean
  selected: boolean
}

type TreeProps<T, K extends string = string> = {
  /** Names the tree. */
  label: string
  nodes: readonly T[]
  /** Unique in the tree. */
  nodeKey: (node: T) => K
  /** The item's accessible name, and what type-ahead matches. */
  nodeLabel: (node: T) => string
  /** A branch's children, `[]` included; `undefined` for a leaf. */
  nodeChildren: (node: T) => readonly T[] | undefined
  /** A node that is a link: the treeitem is the anchor. */
  nodeLink?: (node: T) => { href: string; linkProps?: LinkProps } | undefined
  /** Draws the row, e.g. a count or a kind; default its label. */
  renderNode?: (node: T, state: TreeNodeState) => ReactNode
  expanded?: readonly NoInfer<K>[]
  defaultExpanded?: readonly NoInfer<K>[]
  onExpandedChange?: (keys: NoInfer<K>[]) => void
  /** Single selection, shown as aria-selected, only when either is given. */
  selected?: NoInfer<K> | null
  onSelectionChange?: (key: NoInfer<K>) => void
  /** The route's node: aria-current="page". */
  current?: NoInfer<K>
  /** `comfortable` rows are 44px tall; `compact` rows 2rem, for a dense
   *  view. */
  density?: 'comfortable' | 'compact'
  className?: string
}

/** A node as shown: where it sits, and its children's items while it is open. */
type Item<T, K> = {
  node: T
  key: K
  level: number
  setsize: number
  posinset: number
  parent?: Item<T, K>
  branch: boolean
  open: boolean
  kids: Item<T, K>[]
}

/** Type-ahead keeps adding to its text while keys come this close, in ms. */
const TYPING = 500

/** A hierarchy whose branches open and close, as the ARIA tree view: one Tab
 *  stop, arrows that move, open and close, Home and End, type-ahead by label,
 *  Enter that follows a link node or else selects, and Space that selects;
 *  when selection is off, Enter and a press toggle a branch.
 *  Expansion and selection are each controlled with their prop, else not. An
 *  empty tree renders nothing. */
export function Tree<T, K extends string = string>({
  label,
  nodes,
  nodeKey,
  nodeLabel,
  nodeChildren,
  nodeLink,
  renderNode,
  expanded,
  defaultExpanded = [],
  onExpandedChange,
  selected,
  onSelectionChange,
  current,
  density = 'comfortable',
  className,
}: TreeProps<T, K>) {
  usePressableStyle()
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded)
  const [ownSelected, setOwnSelected] = useState<K | null>(null)
  const [active, setActive] = useState<K>()
  const elements = useRef(new Map<K, HTMLElement>())
  const typed = useRef({ text: '', at: 0 })
  const base = useId()
  const { startsWith } = useFilter({ sensitivity: 'base' })
  const open = expanded ?? ownExpanded
  const selecting = selected !== undefined || onSelectionChange !== undefined
  const chosen = selected !== undefined ? selected : ownSelected

  const visible: Item<T, K>[] = []
  const walk = (list: readonly T[], level: number, parent?: Item<T, K>) =>
    list.map((node, i) => {
      const key = nodeKey(node)
      const children = nodeChildren(node)
      const item: Item<T, K> = {
        node,
        key,
        level,
        setsize: list.length,
        posinset: i + 1,
        parent,
        branch: children !== undefined,
        open: children !== undefined && open.includes(key),
        kids: [],
      }
      visible.push(item)
      if (item.open) item.kids = walk(children!, level + 1, item)
      return item
    })
  const roots = walk(nodes, 1)
  if (!roots.length) return null

  const shown = (key: K | null | undefined) =>
    visible.find((item) => item.key === key)?.key
  const stop =
    shown(active) ?? shown(chosen) ?? shown(current) ?? visible[0]!.key

  const expandTo = (next: K[]) => {
    if (expanded === undefined) setOwnExpanded(next)
    onExpandedChange?.(next)
  }
  const toggle = ({ key, open: isOpen }: Item<T, K>) =>
    expandTo(isOpen ? open.filter((k) => k !== key) : [...open, key])
  const select = ({ key }: Item<T, K>) => {
    if (!selecting) return
    if (selected === undefined) setOwnSelected(key)
    onSelectionChange?.(key)
  }
  /** Enter on a node that is no link, or a click on its row. */
  const act = (item: Item<T, K>) =>
    selecting ? select(item) : item.branch && toggle(item)
  const focus = (item: Item<T, K> | undefined) => {
    if (!item) return
    setActive(item.key)
    elements.current.get(item.key)?.focus()
  }
  const typeAhead = (char: string, at: number) => {
    const now = Date.now()
    const t = typed.current
    t.text = now - t.at < TYPING ? t.text + char : char
    t.at = now
    // One key pressed again steps through the nodes it starts.
    const text = [...t.text].every((c) => c === t.text[0]) ? char : t.text
    const from = text.length === 1 ? at + 1 : at
    focus(
      [...visible.slice(from), ...visible.slice(0, from)].find((item) =>
        startsWith(nodeLabel(item.node), text),
      ),
    )
  }

  const keyDown = (
    e: KeyboardEvent<HTMLElement>,
    item: Item<T, K>,
    link: boolean,
  ) => {
    if (e.defaultPrevented || e.target !== e.currentTarget) return
    const at = visible.indexOf(item)
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const inward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const outward = rtl ? 'ArrowRight' : 'ArrowLeft'
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey
    if (e.key === 'ArrowDown') focus(visible[at + 1])
    else if (e.key === 'ArrowUp') focus(visible[at - 1])
    else if (e.key === inward) {
      if (item.branch && !item.open) toggle(item)
      else focus(item.kids[0])
    } else if (e.key === outward) {
      if (item.open) toggle(item)
      else focus(item.parent)
    } else if (e.key === 'Home') focus(visible[0])
    else if (e.key === 'End') focus(visible.at(-1))
    // A link's own Enter clicks it, which follows it.
    else if (e.key === 'Enter' && !link) act(item)
    else if (e.key === ' ') select(item)
    else if (e.key.length === 1 && plain) typeAhead(e.key, at)
    else return
    e.preventDefault()
  }

  const row = (item: Item<T, K>): ReactNode => {
    const { node, key, level, branch, open: isOpen } = item
    const link = nodeLink?.(node)
    const isSelected = selecting && chosen === key
    const group =
      isOpen && item.kids.length > 0
        ? `${base}-${encodeURIComponent(key)}`
        : undefined
    const own = {
      role: 'treeitem',
      'aria-level': level,
      'aria-setsize': item.setsize,
      'aria-posinset': item.posinset,
      'aria-expanded': branch ? isOpen : undefined,
      'aria-selected': selecting ? isSelected : undefined,
      ...(current !== undefined && {
        'aria-current': current === key ? ('page' as const) : undefined,
      }),
      'aria-owns': group,
      'aria-label': renderNode ? nodeLabel(node) : undefined,
      tabIndex: key === stop ? 0 : -1,
      className: 'mc-tree-item',
      ref: (el: HTMLElement | null) => {
        if (!el) return
        elements.current.set(key, el)
        return () => {
          if (elements.current.get(key) === el) elements.current.delete(key)
        }
      },
      onFocus: (e: FocusEvent<HTMLElement>) => {
        link?.linkProps?.onFocus?.(e as FocusEvent<HTMLAnchorElement>)
        if (e.target === e.currentTarget) setActive(key)
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        link?.linkProps?.onKeyDown?.(e as KeyboardEvent<HTMLAnchorElement>)
        keyDown(e, item, Boolean(link))
      },
      onClick: (e: MouseEvent<HTMLElement>) => {
        link?.linkProps?.onClick?.(e as MouseEvent<HTMLAnchorElement>)
        if (link) select(item)
        else act(item)
      },
    }
    const content = (
      <>
        <span
          className="mc-tree-chevron"
          aria-hidden
          onClick={
            branch
              ? (e) => {
                  // Toggles without following the link or selecting.
                  e.preventDefault()
                  e.stopPropagation()
                  toggle(item)
                }
              : undefined
          }
        >
          {branch && <ChevronRightIcon />}
        </span>
        <span className="mc-tree-label">
          {renderNode
            ? renderNode(node, {
                level,
                expanded: isOpen,
                selected: isSelected,
              })
            : nodeLabel(node)}
        </span>
      </>
    )
    return (
      <div key={key} role="none">
        {link ? (
          <a {...link.linkProps} href={link.href} {...own}>
            {content}
          </a>
        ) : (
          <div {...own}>{content}</div>
        )}
        {group && (
          <div role="group" id={group} className="mc-tree-group">
            {item.kids.map(row)}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      role="tree"
      aria-label={label}
      className={cn(
        'mc-tree',
        density === 'compact' && 'mc-tree-compact',
        className,
      )}
    >
      {roots.map(row)}
    </div>
  )
}
