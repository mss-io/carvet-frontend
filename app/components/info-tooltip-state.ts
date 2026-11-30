export type TooltipEvent = 'hover-in' | 'hover-out' | 'keyboard-focus' | 'blur' | 'click' | 'escape' | 'outside'

/** `pinned` means the user clicked or tapped it open, so moving the mouse away no longer closes it. */
export interface TooltipState {
  open: boolean
  pinned: boolean
}

export const CLOSED: TooltipState = { open: false, pinned: false }

/**
 * Open/close rules for InfoTooltip. Hover and keyboard focus open it; a click or tap pins it open
 * (so clicking a hover-opened "?" keeps the help visible) and a click on a pinned one closes it.
 * Blur, Escape and a press outside always close it. Touch taps only send 'click' (the component
 * filters mouse-only hover and keyboard-only focus), so a tap never opens and then closes.
 */
export function nextTooltipState(state: TooltipState, event: TooltipEvent): TooltipState {
  switch (event) {
    case 'hover-in':
    case 'keyboard-focus':
      return { open: true, pinned: state.pinned }
    case 'hover-out':
      return state.pinned ? state : CLOSED
    case 'click':
      return state.pinned ? CLOSED : { open: true, pinned: true }
    case 'blur':
    case 'escape':
    case 'outside':
      return CLOSED
  }
}

/** Horizontal px shift that keeps a bubble spanning [left, right] at least `gutter` px inside the viewport. */
export function clampShift(left: number, right: number, viewport: number, gutter = 16): number {
  if (left < gutter) return gutter - left
  if (right > viewport - gutter) return viewport - gutter - right
  return 0
}
