import { describe, expect, it } from 'vitest'
import { nextTooltipOpen } from './info-tooltip-state'

describe('nextTooltipOpen', () => {
  it('opens on hover-in and keyboard-focus, closes on hover-out, blur, escape', () => {
    expect(nextTooltipOpen(false, 'hover-in')).toBe(true)
    expect(nextTooltipOpen(false, 'keyboard-focus')).toBe(true)
    for (const e of ['hover-out', 'blur', 'escape'] as const) expect(nextTooltipOpen(true, e)).toBe(false)
  })

  it('click toggles', () => {
    expect(nextTooltipOpen(false, 'click')).toBe(true)
    expect(nextTooltipOpen(true, 'click')).toBe(false)
  })
})
