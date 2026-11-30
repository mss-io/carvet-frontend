import { describe, expect, it } from 'vitest'
import { CLOSED, clampShift, nextTooltipState, type TooltipEvent, type TooltipState } from './info-tooltip-state'

const run = (...events: TooltipEvent[]): TooltipState => events.reduce(nextTooltipState, CLOSED)

describe('nextTooltipState', () => {
  it('opens on hover-in and keyboard-focus without pinning', () => {
    expect(run('hover-in')).toEqual({ open: true, pinned: false })
    expect(run('keyboard-focus')).toEqual({ open: true, pinned: false })
  })

  it('closes an unpinned tooltip on hover-out, blur, escape and outside press', () => {
    for (const e of ['hover-out', 'blur', 'escape', 'outside'] as const) expect(run('hover-in', e)).toEqual(CLOSED)
  })

  it('keeps the tooltip open when a hovering mouse user clicks, then pins it', () => {
    expect(run('hover-in', 'click')).toEqual({ open: true, pinned: true })
    expect(run('hover-in', 'click', 'hover-out')).toEqual({ open: true, pinned: true })
  })

  it('keeps the tooltip open when a keyboard user presses Enter after tabbing in', () => {
    expect(run('keyboard-focus', 'click')).toEqual({ open: true, pinned: true })
  })

  it('a tap opens and pins; a second tap closes', () => {
    expect(run('click')).toEqual({ open: true, pinned: true })
    expect(run('click', 'click')).toEqual(CLOSED)
  })

  it('closes a pinned tooltip on outside press, escape and blur', () => {
    for (const e of ['outside', 'escape', 'blur'] as const) expect(run('click', e)).toEqual(CLOSED)
  })
})

describe('clampShift', () => {
  it('shifts a bubble that overflows the left edge back inside the 16px gutter', () => {
    expect(clampShift(-37, 187, 640)).toBe(53)
  })
  it('shifts a bubble that overflows the right edge back inside the 16px gutter', () => {
    expect(clampShift(564, 788, 768)).toBe(-36)
  })
  it('leaves a bubble that already fits alone', () => {
    expect(clampShift(100, 324, 768)).toBe(0)
  })
})
