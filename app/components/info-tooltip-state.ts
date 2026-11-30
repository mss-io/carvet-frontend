export type TooltipEvent = 'hover-in' | 'hover-out' | 'keyboard-focus' | 'blur' | 'click' | 'escape'

/**
 * Open/close rules for InfoTooltip. Hover and keyboard focus open it, a click or tap toggles it,
 * and leaving, blurring or Escape closes it. Touch taps only send 'click' (the component filters
 * mouse-only hover and keyboard-only focus), so a tap never opens and then immediately closes.
 */
export function nextTooltipOpen(open: boolean, event: TooltipEvent): boolean {
  switch (event) {
    case 'hover-in':
    case 'keyboard-focus':
      return true
    case 'hover-out':
    case 'blur':
    case 'escape':
      return false
    case 'click':
      return !open
  }
}
