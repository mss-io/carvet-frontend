export interface SelectOption {
  value: string
  label: string
}

export type SelectAction = 'open' | 'close' | 'pick' | 'next' | 'prev' | 'first' | 'last' | 'none'

/** Case-insensitive substring match on the label; a blank query returns the list unchanged. */
export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return options
  return options.filter((o) => o.label.toLowerCase().includes(needle))
}

export function moveActive(current: number, move: 'next' | 'prev' | 'first' | 'last', length: number): number {
  if (length <= 0) return -1
  if (move === 'first') return 0
  if (move === 'last') return length - 1
  if (current < 0 || current >= length) return move === 'next' ? 0 : length - 1
  return (current + (move === 'next' ? 1 : -1) + length) % length
}

/** First option after `from` (wrapping, `from` itself last) whose label starts with `buffer`. */
export function typeAheadIndex(options: SelectOption[], buffer: string, from: number): number {
  const needle = buffer.toLowerCase()
  if (!needle || options.length === 0) return -1
  const n = options.length
  for (let step = 1; step <= n; step++) {
    const i = (((from + step) % n) + n) % n
    if (options[i].label.toLowerCase().startsWith(needle)) return i
  }
  return -1
}

export function keyToAction(key: string, opts: { open: boolean; searchable: boolean; altKey: boolean }): SelectAction {
  if (!opts.open) {
    if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter') return 'open'
    if (key === ' ' && !opts.searchable) return 'open'
    return 'none'
  }
  if (opts.altKey && key === 'ArrowUp') return 'close'
  switch (key) {
    case 'ArrowDown':
      return 'next'
    case 'ArrowUp':
      return 'prev'
    case 'Home':
      return 'first'
    case 'End':
      return 'last'
    case 'Enter':
      return 'pick'
    case ' ':
      return opts.searchable ? 'none' : 'pick'
    case 'Escape':
    case 'Tab':
      return 'close'
    default:
      return 'none'
  }
}

export function panelPlacement(
  rect: { top: number; bottom: number },
  viewportHeight: number,
  panelHeight: number,
): 'below' | 'above' {
  const below = viewportHeight - rect.bottom
  return below < panelHeight && rect.top > below ? 'above' : 'below'
}

/** Whether a click on the control toggles the panel. An open searchable panel stays open so the user can place the caret. */
export function toggleOnInputClick(open: boolean, searchable: boolean): boolean {
  return !(open && searchable)
}

/**
 * Filter text when typing reaches a closed searchable field without a keydown we could act on
 * (Android virtual keyboards send key "Unidentified"): the browser appended to the shown label.
 */
export function queryFromClosedInput(nextValue: string, selectedLabel: string): string {
  return selectedLabel && nextValue.startsWith(selectedLabel) ? nextValue.slice(selectedLabel.length) : nextValue
}

const PANEL_GAP = 8
const PANEL_MIN_HEIGHT = 96

/** Caps the panel to the room on its side of the control, never below a usable floor. */
export function panelMaxHeight(
  rect: { top: number; bottom: number },
  viewportHeight: number,
  placement: 'below' | 'above',
  maxHeight: number,
): number {
  const room = (placement === 'below' ? viewportHeight - rect.bottom : rect.top) - PANEL_GAP
  return Math.min(maxHeight, Math.max(PANEL_MIN_HEIGHT, room))
}
