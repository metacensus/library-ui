import {
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react'
import { Button } from 'react-aria-components/Button'
import {
  Header,
  Menu as AriaMenu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  RootMenuTriggerStateContext,
} from 'react-aria-components/Menu'
import { Pressable } from 'react-aria-components/Pressable'
import type { Button as McButton } from '../../input/Button.js'
import { Tooltip } from '../../input/app/Tooltip.js'
import { panel, type Align } from '../../input/app/panel.js'
import { cn } from '../../ground/cn.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlayScope, useOverlayState } from '../../ground/app/overlay.js'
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

type Item<K> = { id: K; label: string; disabled?: boolean }
type Section<K> = { title: string; items: Item<K>[] }

type MenuProps<K extends string> = TriggerProps & {
  items: (Item<K> | Section<K>)[]
  onAction?: (id: K) => void
} & (
    | { selected?: undefined; onSelectionChange?: undefined }
    | { selected: K[]; onSelectionChange: (ids: K[]) => void }
  )

/** The trigger's button, shared with Popover. */
export const triggerButton = (
  { trigger, label, variant = 'secondary' }: TriggerProps,
  locate: (opener: Element | null) => void,
  haspopup?: 'dialog',
) => {
  const button = (
    <Button
      ref={locate}
      className={cn('mc-button', `mc-button-${variant}`)}
      aria-haspopup={haspopup}
    >
      {trigger}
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
    className="mc-menu-item"
    isDisabled={item.disabled}
  >
    {item.label}
  </MenuItem>
)

/** A list of actions opened from a trigger. With `selected`, its items are
 *  checkboxes, and a toggle reports the new set. */
export function Menu<K extends string>(props: MenuProps<K>) {
  return useOverlayScope()?.kind === 'popover' ? (
    <FocusTrigger trigger={props}>
      {(close) => list(props, selecting(props) ? undefined : close)}
    </FocusTrigger>
  ) : (
    <Floating {...props} />
  )
}

const selecting = (p: { selected?: unknown }) => p.selected !== undefined

/** The menu's list; an action in `after` mode also calls it. */
function list<K extends string>(
  { items, onAction, selected, onSelectionChange }: MenuProps<K>,
  after?: () => void,
) {
  const enabled = items
    .flatMap((i) => ('items' in i ? i.items : [i]))
    .filter((i) => !i.disabled)
    .map((i) => i.id)
  return (
    <AriaMenu
      className="mc-menu"
      onAction={(id) => {
        onAction?.(id as K)
        after?.()
      }}
      selectionMode={selected ? 'multiple' : undefined}
      selectedKeys={selected}
      onSelectionChange={(keys) =>
        onSelectionChange?.(keys === 'all' ? enabled : ([...keys] as K[]))
      }
    >
      {items.map((i) =>
        'items' in i ? (
          <MenuSection key={i.title} id={i.title}>
            <Header className="mc-menu-header">{i.title}</Header>
            {i.items.map(option)}
          </MenuSection>
        ) : (
          option(i)
        ),
      )}
    </AriaMenu>
  )
}

function Floating<K extends string>(props: MenuProps<K>) {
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
