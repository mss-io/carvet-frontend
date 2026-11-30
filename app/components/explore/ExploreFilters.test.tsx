import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ExploreFilters } from './ExploreFilters'

const render = () =>
  renderToString(
    <MemoryRouter>
      <ExploreFilters
        fuel="all"
        vehicleClass="all"
        classes={['Compact', 'Minivan']}
        resultsSummary=""
        activeFilterSummary=""
        status=""
        onFuel={() => {}}
        onClass={() => {}}
        onReset={() => {}}
      />
    </MemoryRouter>,
  ).replace(/<!-- -->/g, '')

describe('ExploreFilters', () => {
  it('renders both filters as shared comboboxes', () => {
    const out = render()
    expect(out.match(/role="combobox"/g)?.length).toBe(2)
    expect(out).toContain('aria-label="Filter by fuel type"')
    expect(out).toContain('aria-label="Filter by vehicle class"')
    expect(out).toContain('value="All fuel types"')
    expect(out).toContain('value="All classes"')
    expect(out).not.toContain('<select')
  })
})
