import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { Icon } from './Icon'
import {
  filterOptions,
  keyToAction,
  moveActive,
  panelMaxHeight,
  panelPlacement,
  queryFromClosedInput,
  toggleOnInputClick,
  typeAheadIndex,
  typeAheadStart,
  type SelectOption,
} from './select-state'

export type { SelectOption }

const PANEL_HEIGHT = 256
const TYPE_AHEAD_MS = 500

/**
 * Shared tom-select style dropdown: an ARIA combobox on a single <input> plus a listbox panel.
 * `searchable` turns the control into a filter box while open. `className` adds classes to the
 * control and option labels (e.g. `font-code`). Browser-only work (measuring, listeners,
 * scrolling) happens in handlers and effects, so the closed control prerenders identically.
 */
export function Select({
  id,
  value,
  options,
  onChange,
  searchable = false,
  placeholder,
  invalid,
  describedBy,
  ariaLabel,
  labelId,
  className,
  disabled,
}: {
  id?: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  searchable?: boolean
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  ariaLabel?: string
  /** Id of the visible label; names the listbox (the input is named by `<label htmlFor>`). */
  labelId?: string
  className?: string
  disabled?: boolean
}) {
  const autoId = useId()
  const baseId = id ?? autoId
  const listId = `${baseId}-list`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const [placement, setPlacement] = useState<'below' | 'above'>('below')
  const [maxHeight, setMaxHeight] = useState(PANEL_HEIGHT)
  const rootRef = useRef<HTMLDivElement>(null)
  const typeAhead = useRef({ text: '', at: 0 })

  const selectedIndex = options.findIndex((o) => o.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null
  // An out-of-list value (e.g. a make the API returned) is shown as-is so an error naming it matches the field.
  const shownText = selected ? selected.label : value
  const visible = searchable && open ? filterOptions(options, query) : options

  function openPanel() {
    if (disabled) return
    const rect = rootRef.current?.getBoundingClientRect()
    if (rect) {
      const nextPlacement = panelPlacement(rect, window.innerHeight, PANEL_HEIGHT)
      setPlacement(nextPlacement)
      setMaxHeight(panelMaxHeight(rect, window.innerHeight, nextPlacement, PANEL_HEIGHT))
    }
    setOpen(true)
    setQuery('')
    setActive(selectedIndex >= 0 ? selectedIndex : options.length > 0 ? 0 : -1)
  }

  function closePanel() {
    setOpen(false)
    setQuery('')
  }

  function pick(index: number) {
    const option = visible[index]
    if (!option) return
    if (option.value !== value) onChange(option.value)
    closePanel()
  }

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) closePanel()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (!open || active < 0) return
    document.getElementById(`${baseId}-opt-${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, baseId])

  function runTypeAhead(key: string) {
    const now = Date.now()
    const text = now - typeAhead.current.at < TYPE_AHEAD_MS ? typeAhead.current.text + key : key
    typeAhead.current = { text, at: now }
    const current = open ? active : selectedIndex
    const index = typeAheadIndex(options, text, typeAheadStart(current, text.length))
    if (index < 0) return
    if (open) setActive(index)
    else if (options[index].value !== value) onChange(options[index].value)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return
    const typing = typeAhead.current.text !== '' && Date.now() - typeAhead.current.at < TYPE_AHEAD_MS
    const action = keyToAction(e.key, { open, searchable, altKey: e.altKey, typing })
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey
    if (action === 'none') {
      if (!printable) return
      if (!searchable) {
        e.preventDefault()
        runTypeAhead(e.key)
      } else if (!open) {
        // Clear the label first; the typed character then lands in the empty filter box.
        openPanel()
      }
      return
    }
    if (e.key !== 'Tab') e.preventDefault()
    switch (action) {
      case 'open':
        openPanel()
        break
      case 'close':
        closePanel()
        break
      case 'pick':
        if (active >= 0) pick(active)
        break
      default:
        setActive(moveActive(active, action, visible.length))
    }
  }

  function onInputChange(e: ChangeEvent<HTMLInputElement>) {
    if (!searchable) return
    let next = e.target.value
    if (!open) {
      next = queryFromClosedInput(next, shownText)
      openPanel()
    }
    setQuery(next)
    setActive(filterOptions(options, next).length > 0 ? 0 : -1)
  }

  const editing = searchable && open
  const extra = className ? ` ${className}` : ''

  return (
    <div ref={rootRef} className="relative">
      <input
        id={baseId}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        aria-autocomplete={searchable ? 'list' : 'none'}
        aria-activedescendant={open && active >= 0 ? `${baseId}-opt-${active}` : undefined}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        readOnly={!searchable}
        disabled={disabled}
        placeholder={editing ? shownText || placeholder : placeholder}
        className={`field pr-10 text-left ${disabled ? 'opacity-50 cursor-not-allowed' : editing ? 'cursor-text' : 'cursor-pointer'}${
          invalid ? ' border-error' : ''
        }${extra}`}
        value={editing ? query : shownText}
        onChange={onInputChange}
        onClick={() => {
          if (!toggleOnInputClick(open, searchable)) return
          if (open) closePanel()
          else openPanel()
        }}
        onKeyDown={onKeyDown}
        onBlur={closePanel}
      />
      <Icon
        name="chevron-down"
        className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant transition-transform ${
          open ? 'rotate-180' : ''
        }`}
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          aria-label={labelId ? undefined : ariaLabel}
          style={{ maxHeight }}
          className={`absolute left-0 right-0 z-30 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg py-1 ${
            placement === 'above' ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
          onMouseDown={(e) => e.preventDefault()}
        >
          {visible.length === 0 ? (
            <li role="presentation" className="px-3 py-2 font-body-sm text-body-sm text-on-surface-variant">
              No matches
            </li>
          ) : (
            visible.map((option, i) => {
              const isSelected = option.value === value
              return (
                <li
                  key={option.value}
                  id={`${baseId}-opt-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`px-3 py-2 font-body-sm text-body-sm flex items-center justify-between gap-2 cursor-pointer ${
                    i === active ? 'bg-surface-container-low' : ''
                  } ${isSelected ? 'text-primary font-medium' : 'text-on-surface'}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(i)}
                >
                  <span className={className}>{option.label}</span>
                  {isSelected && <Icon name="circle-check" className="shrink-0" />}
                </li>
              )
            })
          )}
        </ul>
      )}
    </div>
  )
}
