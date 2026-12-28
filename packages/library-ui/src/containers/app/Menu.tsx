import {
  useEffect,
  useLayoutEffect,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react'
import { Button } from 'react-aria-components/Button'
import { OverlayTriggerStateContext } from 'react-aria-components/Dialog'
import {
  Header,
  Keyboard,
  Menu as AriaMenu,
  MenuContext,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Text,
  RootMenuTriggerStateContext,
  type Selection,
} from 'react-aria-components/Menu'
import { Pressable } from 'react-aria-components/Pressable'
import { useMenuTriggerState } from 'react-stately/useMenuTriggerState'
import type { Button as McButton } from '../../input/Button.js'
import { Tooltip } from '../../input/app/Tooltip.js'
import { panel, type Align } from '../../input/app/panel.js'
import { cn } from '../../ground/cn.js'
import { ChevronRightIcon } from '../../glyphs/icons/ChevronRightIcon.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import {
  useOverlay,
  useOverlayScope,
  useOverlayState,
} from '../../ground/app/overlay.js'
import { Dialog } from './Dialog.js'

/** What opens a Menu or a Popover: a button, and the panel's place below it. */
export type TriggerProps = {
  trigger: ReactNode
  /** The trigger's accessible name and Tooltip, where its content is an
   *  icon alone. */
  label?: string
  variant?: ComponentProps<typeof McButton>['variant']
  align?: Align
  /** On the panel, to size it. */
  className?: string
}

/** What opens a Popover in place of its trigger button: an element of the
 *  app's. */
export type OpenerProps = {
  /** One focusable DOM element with an interactive role that takes a ref and
   *  spreads its props, such as a `<button>`. Its press opens the panel, and
   *  it keeps its own props, `tabIndex` among them. */
  opener: ReactElement
  /** The panel's name, and its focus mode's title. */
  label: string
  /** The opener's accessible name and Tooltip, where it shows an icon alone;
   *  an opener given it carries no `aria-label` or `aria-labelledby` of its
   *  own, which would name it apart from the words shown. Without it, the
   *  opener keeps its own name. */
  openerLabel?: string
  align?: Align
  className?: string
}

type Item<K> = {
  id: K
  label: string
  /** A drawn icon from library-ui, before the label. */
  icon?: ReactNode
  /** A second line, in the secondary ink. */
  description?: string
  /** The keys that take it, drawn at the end: "⌘K". */
  shortcut?: string
  /** It destroys, discards or cannot be undone: drawn in Garnet, in a last
   *  section of its own. */
  danger?: boolean
  disabled?: boolean
}
type Section<K> = { title: string; items: Item<K>[] }

/** What opens a Menu at a point in place of its trigger button: the app,
 *  which listens for the context menu, decides whether it opens, and holds
 *  whether it is open. */
type PointProps = {
  /** Where the menu opens, in client pixels: it grows from the point, 6px
   *  below it. `null` while it is closed. */
  at: { x: number; y: number } | null
  /** Called when Escape, a press or right-click outside, or an action closes
   *  it; set `at` to `null`. */
  onClose: () => void
  /** The menu's name. */
  label: string
  /** On the panel, to size it. */
  className?: string
}

type MenuProps<K extends string> = (
  | (TriggerProps & { at?: never; onClose?: never })
  | (PointProps & { trigger?: never; variant?: never; align?: never })
) & {
  items: (Item<K> | Section<K>)[]
  onAction?: (id: K) => void
} & (
    | {
        selectionMode?: undefined
        selected?: undefined
        onSelectionChange?: undefined
      }
    | {
        selectionMode?: 'multiple'
        selected: K[]
        onSelectionChange: (ids: K[]) => void
      }
    | {
        selectionMode: 'single'
        selected: K
        onSelectionChange: (id: K) => void
      }
  )

/** The trigger's button, shared with Popover; a menu's ends in a chevron
 *  that turns while it is open. */
export const triggerButton = (
  { trigger, label, variant = 'secondary' }: TriggerProps,
  locate: (opener: Element | null) => void,
  haspopup?: 'dialog',
) => {
  const menu = haspopup === undefined
  const button = (
    <Button
      ref={locate}
      className={cn(
        'mc-button',
        `mc-button-${variant}`,
        menu && 'mc-button-icon-end mc-menu-trigger',
      )}
      aria-haspopup={haspopup}
    >
      {trigger}
      {menu && (
        <span aria-hidden="true" className="mc-button-glyph-end">
          <ChevronRightIcon className="mc-menu-chevron" />
        </span>
      )}
    </Button>
  )
  return label ? <Tooltip label={label}>{button}</Tooltip> : button
}

/** The app's opener, pressed through React Aria's `Pressable`, shared with
 *  Popover. `Pressable` types its child as a DOM element, and a component
 *  that spreads its props and ref onto one is pressed the same. `Tooltip`
 *  clones the `Pressable`, which passes the name and the handlers on to the
 *  opener beneath its own props. */
export const opening = (
  { opener, openerLabel }: OpenerProps,
  props: Omit<ComponentProps<typeof Pressable>, 'children'>,
) => {
  const pressable = (
    <Pressable aria-haspopup="dialog" {...props}>
      {opener as ComponentProps<typeof Pressable>['children']}
    </Pressable>
  )
  return openerLabel ? (
    <Tooltip label={openerLabel}>{pressable}</Tooltip>
  ) : (
    pressable
  )
}

/** What a `Popover` or `Menu` opens inside another: its trigger, as a
 *  button or the app's opener, opens its content in focus mode, titled by
 *  the `label` or the trigger's words. The panel it sits in stays open
 *  beneath, and closing the focus mode returns to it. `children` may take
 *  the function that closes it. */
export function FocusTrigger({
  trigger: props,
  children,
}: {
  trigger: (TriggerProps & { opener?: never }) | OpenerProps
  children: ReactNode | ((close: () => void) => ReactNode)
}) {
  usePressableStyle()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const [opens, title] = props.opener
    ? [opening(props, { onPress: () => setOpen(true) }), props.label]
    : [focusButton(props, () => setOpen(true)), props.label ?? props.trigger]
  return (
    <>
      {opens}
      <Dialog open={open} onClose={close} title={title}>
        {/* An action closes the focus mode, not the panel's trigger. */}
        <RootMenuTriggerStateContext value={null}>
          {typeof children === 'function' ? children(close) : children}
        </RootMenuTriggerStateContext>
      </Dialog>
    </>
  )
}

const focusButton = (
  { trigger, label, variant = 'secondary' }: TriggerProps,
  onPress: () => void,
) => {
  const button = (
    <Button
      className={cn('mc-button', `mc-button-${variant}`)}
      aria-haspopup="dialog"
      onPress={onPress}
    >
      {trigger}
    </Button>
  )
  return label ? <Tooltip label={label}>{button}</Tooltip> : button
}

const option = <K extends string>(item: Item<K>) => (
  <MenuItem
    key={item.id}
    id={item.id}
    textValue={item.label}
    className={cn('mc-menu-item', item.danger && 'mc-menu-item-danger')}
    isDisabled={item.disabled}
  >
    {item.icon && <span className="mc-menu-icon">{item.icon}</span>}
    <span className="mc-menu-words">
      <Text slot="label">{item.label}</Text>
      {item.description && (
        <Text slot="description" className="mc-menu-description">
          {item.description}
        </Text>
      )}
    </span>
    {item.shortcut && (
      <Keyboard className="mc-menu-shortcut">{item.shortcut}</Keyboard>
    )}
  </MenuItem>
)

/** A list of actions opened from a trigger, growing from it. With
 *  `selected`, its items are checkboxes, and a toggle reports the new set;
 *  with `selectionMode="single"` too, they are radio choices, exactly one
 *  checked, and a choice reports its id. Its `danger` items gather in a last
 *  section, after a hairline. Given `at` in place of `trigger`, it opens at
 *  that point, with no trigger, as a context menu does. */
export function Menu<K extends string>(props: MenuProps<K>) {
  const scope = useOverlayScope()?.kind
  if (props.at !== undefined) return <AtPoint {...props} at={props.at} />
  return scope === 'popover' ? (
    <FocusTrigger trigger={props}>
      {(close) => list(props, toggling(props) ? undefined : close)}
    </FocusTrigger>
  ) : (
    <Floating {...props} />
  )
}

/** Whether a choice leaves the list open: a multiple selection's toggle. */
const toggling = <K extends string>(p: MenuProps<K>) =>
  p.selected !== undefined && p.selectionMode !== 'single'

/** The menu's list; an action in `after` mode also calls it. */
function list<K extends string>(props: MenuProps<K>, after?: () => void) {
  const { items, onAction } = props
  const all = items.flatMap((i) => ('items' in i ? i.items : [i]))
  const safe = (list: Item<K>[]) => list.filter((i) => !i.danger)
  const danger = all.filter((i) => i.danger)
  return (
    <AriaMenu
      className="mc-menu"
      onAction={(id) => {
        onAction?.(id as K)
        after?.()
      }}
      {...selection(props)}
    >
      {items.map((i) =>
        'items' in i
          ? safe(i.items).length > 0 && (
              <MenuSection key={i.title} id={i.title}>
                <Header className="mc-menu-header">{i.title}</Header>
                {safe(i.items).map(option)}
              </MenuSection>
            )
          : i.danger
            ? null
            : option(i),
      )}
      {danger.length > 0 && (
        <MenuSection id="mc-menu-danger">{danger.map(option)}</MenuSection>
      )}
    </AriaMenu>
  )
}

/** React Aria's selection props for the menu's form. */
function selection<K extends string>(props: MenuProps<K>) {
  if (props.selectionMode === 'single') {
    const { selected, onSelectionChange } = props
    return {
      selectionMode: 'single',
      disallowEmptySelection: true,
      selectedKeys: [selected],
      onSelectionChange: (keys: Selection) => {
        const [id] = keys === 'all' ? [] : [...keys]
        if (id !== undefined && id !== selected) onSelectionChange(id as K)
      },
    } as const
  }
  const { items, selected, onSelectionChange } = props
  if (!selected || !onSelectionChange) return {}
  const enabled = items
    .flatMap((i) => ('items' in i ? i.items : [i]))
    .filter((i) => !i.disabled)
    .map((i) => i.id)
  return {
    selectionMode: 'multiple',
    selectedKeys: selected,
    onSelectionChange: (keys: Selection) =>
      onSelectionChange(keys === 'all' ? enabled : ([...keys] as K[])),
  } as const
}

function Floating<K extends string>(props: MenuProps<K> & TriggerProps) {
  usePressableStyle()
  const { refs, locate, raise, portal, layer } = useLayer()
  const overlay = useOverlayState('popover', undefined, refs)
  return (
    <MenuTrigger {...overlay}>
      {triggerButton(props, locate)}
      {layer}
      <Popover
        ref={raise}
        {...panel({ ...props, surface: true })}
        UNSTABLE_portalContainer={portal}
      >
        {list(props)}
      </Popover>
    </MenuTrigger>
  )
}

/** The menu at a point: React Aria's menu under the contexts its
 *  `MenuTrigger` gives one, the state holding the point. It opens a render
 *  after `at` is set, having read what holds focus, which the overlay stack
 *  and React Aria return focus to as it closes. */
function AtPoint<K extends string>(props: MenuProps<K> & PointProps) {
  usePressableStyle()
  const { at, onClose } = props
  const { refs, locate, raise, portal, layer } = useLayer()
  const [held, setHeld] = useState(false)
  const asked = at !== null
  useLayoutEffect(() => {
    if (asked) {
      const el = document.activeElement
      locate(el instanceof HTMLElement || el instanceof SVGElement ? el : null)
    }
    setHeld(asked)
  }, [asked, locate])
  const open = asked && held
  useOverlay('popover', open, {
    close: onClose,
    trigger: refs.trigger,
    panel: refs.panel,
  })
  const trigger = useMenuTriggerState({
    isOpen: open,
    onOpenChange: (to) => !to && onClose(),
    trigger: 'contextMenu',
  })
  const state = { ...trigger, point: at }
  // A right-click outside closes the menu, and the browser's own opens.
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      const right = e.button === 2 || (e.button === 0 && e.ctrlKey)
      if (right && !refs.panel.current?.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open, onClose, refs.panel])
  return (
    <>
      {layer}
      <OverlayTriggerStateContext value={state}>
        <RootMenuTriggerStateContext value={state}>
          <MenuContext
            value={{
              'aria-label': props.label,
              autoFocus: 'first',
              onClose,
            }}
          >
            <Popover
              ref={raise}
              trigger="MenuTrigger"
              triggerRef={refs.trigger}
              aria-label={props.label}
              {...panel({ ...props, surface: true })}
              // The panel's minimum width ignores the opener's, which may span
              // the page.
              style={
                { zIndex: undefined, '--trigger-width': '0px' } as CSSProperties
              }
              UNSTABLE_portalContainer={portal}
            >
              {list(props)}
            </Popover>
          </MenuContext>
        </RootMenuTriggerStateContext>
      </OverlayTriggerStateContext>
    </>
  )
}
