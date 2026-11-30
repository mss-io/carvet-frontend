import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { InfoTooltip } from './InfoTooltip'

// Strip React's text-node separators before asserting on text.
const out = renderToString(<InfoTooltip label="Help text" name="What is X?" />).replace(/<!-- -->/g, '')

describe('InfoTooltip', () => {
  it('renders a labelled button linked to a hidden tooltip', () => {
    expect(out).toMatch(/<button[^>]*type="button"/)
    expect(out).toContain('aria-label="What is X?"')
    const id = out.match(/aria-describedby="([^"]+)"/)?.[1]
    expect(id).toBeTruthy()
    const bubble = out.match(/<span[^>]*role="tooltip"[^>]*>/)?.[0] ?? ''
    expect(bubble).toContain(`id="${id}"`)
    expect(bubble).toMatch(/\shidden(=""|\s|>)/)
    expect(out).toContain('Help text')
  })

  it('resets eyebrow casing and pins the bubble on small screens', () => {
    expect(out).toContain('normal-case')
    expect(out).toContain('tracking-normal')
    expect(out).toMatch(/fixed[^"]*inset-x-4[^"]*bottom-4/)
    expect(out).not.toMatch(/slate-800|text-white/)
  })

  it('does not announce a collapsed/expanded state on the trigger', () => {
    expect(out).not.toContain('aria-expanded')
  })

  it('bridges the hover gap with padding so moving onto the bubble keeps it open', () => {
    expect(out).toContain('sm:pb-2')
    expect(out).not.toContain('sm:mb-2')
  })
})
