import { useContext, type ReactNode, type Ref } from 'react'
import {
  ComboBox,
  ComboBoxStateContext,
  Input,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
} from 'react-aria-components/ComboBox'
import { Header } from 'react-aria-components/ListBox'
import { CheckIcon } from '../../glyphs/icons/CheckIcon.js'
import { cn } from '../../ground/cn.js'
import { useControl, useLabelId } from '../form.js'
import { panel } from './panel.js'
import { usePressableStyle } from '../../ground/app/pressable.js'
import { useLayer } from '../../ground/app/layer.js'
import { useOverlay } from '../../ground/app/overlay.js'
import { trimPaste } from './trimPaste.js'

/** The open list, held in the overlay stack: Escape closes it and restores the
 *  picked text before anything it sits in. */
function OpenList() {
  const state = useContext(ComboBoxStateContext)
  useOverlay('field', Boolean(state?.isOpen), { close: () => state?.revert() })
  return null
}

export type ComboboxSection<T> = { title: string; items: readonly T[] }

type ComboboxProps<T, K extends string> = {
  /** The records as they come; or `sections`, each under a heading. */
  items?: readonly T[]
  sections?: readonly ComboboxSection<T>[]
  itemKey: (item: T) => K
  /** The option's accessible name, and the text the filter matches. */
  itemLabel: (item: T) => string
  /** Draws the option; default its label. */
  renderItem?: (item: T) => ReactNode
  itemDisabled?: (item: T) => boolean
  /** Picked: controlled with `value`, `null` picking none, else not. */
  value?: NoInfer<K> | null
  defaultValue?: NoInfer<K> | null
  onChange?: (key: NoInfer<K> | null, item: T | undefined) => void
  /** The typed text, controlled where the consumer fetches matches. */
  inputValue?: string
  onInputChange?: (text: string) => void
  /** Default true: contains, case- and accent-insensitive in the locale.
   *  False: items arrive filtered. */
  filter?: boolean
  /** Default 'input'; 'focus' opens the list as the input takes focus. */
  openOn?: 'input' | 'focus'
  /** Submits the picked key. */
  name?: string
  placeholder?: string
  disabled?: boolean
  /** The list's text when nothing matches. */
  emptyLabel?: string
  id?: string
  /** Its name outside a Field; inside one, the Field's Label names it. */
  'aria-label'?: string
  'aria-describedby'?: string
  className?: string
  ref?: Ref<HTMLInputElement>
}

/** A text input that filters a list of records and picks one, the ARIA
 *  combobox with a listbox popup. Inside a Field it takes the Field's id,
 *  label, description and error. Many picks are a Combobox whose picks become
 *  removable Chips. */
export function Combobox<T, K extends string = string>({
  items = [],
  sections,
  itemKey,
  itemLabel,
  renderItem = itemLabel,
  itemDisabled,
  onChange,
  filter = true,
  openOn = 'input',
  placeholder,
  disabled,
  emptyLabel = 'No matches',
  className,
  ref,
  ...props
}: ComboboxProps<T, K>) {
  usePressableStyle()
  const control = useControl(props)
  const labelId = useLabelId()
  const { locate, raise, portal, layer } = useLayer()
  const all = sections ? sections.flatMap((s) => s.items) : items
  const option = (item: T) => (
    <ListBoxItem
      key={itemKey(item)}
      id={itemKey(item)}
      textValue={itemLabel(item)}
      isDisabled={itemDisabled?.(item)}
      className="mc-combobox-option"
    >
      {({ isSelected }) => (
        <>
          {renderItem(item)}
          {isSelected && <CheckIcon className="mc-combobox-check" />}
        </>
      )}
    </ListBoxItem>
  )
  return (
    <ComboBox
      ref={locate}
      id={control.id}
      aria-label={props['aria-label']}
      aria-labelledby={props['aria-label'] ? undefined : labelId}
      value={props.value}
      defaultValue={props.defaultValue}
      onChange={(key) =>
        onChange?.(
          key as K | null,
          all.find((item) => itemKey(item) === key),
        )
      }
      inputValue={props.inputValue}
      onInputChange={props.onInputChange}
      defaultFilter={filter ? undefined : () => true}
      menuTrigger={openOn}
      name={props.name}
      isDisabled={disabled}
      // The Field holds the error, so the browser is not told one.
      isInvalid={Boolean(control['aria-invalid'])}
      validationBehavior="aria"
      allowsEmptyCollection
      className={cn('mc-combobox', className)}
    >
      <Input
        ref={ref}
        className="mc-control"
        placeholder={placeholder}
        enterKeyHint="done"
        onPaste={trimPaste}
        aria-describedby={control['aria-describedby']}
      />
      <Popover
        ref={raise}
        {...panel({ className: 'mc-combobox-panel' })}
        UNSTABLE_portalContainer={portal}
      >
        <ListBox
          className="mc-combobox-list"
          renderEmptyState={() => (
            <p className="mc-combobox-empty">{emptyLabel}</p>
          )}
        >
          {sections
            ? sections.map((section) => (
                <ListBoxSection key={section.title} id={section.title}>
                  <Header className="mc-combobox-header">
                    {section.title}
                  </Header>
                  {section.items.map(option)}
                </ListBoxSection>
              ))
            : items.map(option)}
        </ListBox>
      </Popover>
      {layer}
      <OpenList />
    </ComboBox>
  )
}
