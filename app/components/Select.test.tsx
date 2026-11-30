import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Select } from './Select'

const options = [
  { value: 'a', label: 'Acura' },
  { value: 't', label: 'Toyota' },
]

const render = (overrides?: Partial<Parameters<typeof Select>[0]>) =>
  renderToString(<Select value="t" options={options} onChange={() => {}} {...overrides} />).replace(/<!-- -->/g, '')

describe('Select', () => {
  it('renders the selected label, combobox ARIA and the chevron when closed', () => {
    const out = render()
    expect(out).toContain('role="combobox"')
    expect(out).toContain('aria-expanded="false"')
    expect(out).toContain('aria-haspopup="listbox"')
    expect(out).toContain('value="Toyota"')
    expect(out).toContain('<svg')
    expect(out).not.toContain('role="listbox"')
  })

  it('shows the placeholder and empty value when the value is not in the options', () => {
    const out = render({ value: 'Nope', placeholder: 'Choose a make' })
    expect(out).toContain('placeholder="Choose a make"')
    expect(out).toContain('value=""')
  })

  it('wires invalid, describedBy, id, ariaLabel and extra classes onto the input', () => {
    const out = render({ id: 'fMake', invalid: true, describedBy: 'errMake', ariaLabel: 'Filter', className: 'font-code' })
    expect(out).toContain('id="fMake"')
    expect(out).toContain('aria-invalid="true"')
    expect(out).toContain('aria-describedby="errMake"')
    expect(out).toContain('aria-label="Filter"')
    expect(out).toMatch(/class="[^"]*font-code[^"]*"/)
    expect(out).toMatch(/class="[^"]*border-error[^"]*"/)
  })

  it('is read-only when not searchable and editable when searchable', () => {
    expect(render({ searchable: false })).toContain('readOnly=""')
    expect(render({ searchable: true })).not.toContain('readOnly=""')
  })
})
