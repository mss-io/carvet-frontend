import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { NO_MATCH_ANNOUNCEMENT, NoMatchHint } from './NoMatchHint'

describe('NoMatchHint', () => {
  it('renders the friendly no-match hint with a fill-in button and no em-dash', () => {
    const out = renderToString(<NoMatchHint onFillForm={() => {}} />).replace(/<!-- -->/g, '')
    expect(out).toContain('No match in our data.')
    expect(out).toContain('<strong>Your vehicle</strong>')
    expect(out).toContain('<strong>Predict</strong>')
    expect(out).toContain('even for cars that were never tested.')
    expect(out).toMatch(/<button[^>]*type="button"[^>]*>Fill in Your vehicle<\/button>/)
    expect(out).not.toContain('—')
    expect(NO_MATCH_ANNOUNCEMENT).toBe(
      "No match in our data. That's fine. Fill in the specs in Your vehicle and click Predict for an estimate, even for cars that were never tested.",
    )
  })
})
