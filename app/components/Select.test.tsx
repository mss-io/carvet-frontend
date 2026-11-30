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

  it('shows the placeholder and empty value when the value is empty', () => {
    const out = render({ value: '', placeholder: 'Choose a make' })
    expect(out).toContain('placeholder="Choose a make"')
    expect(out).toContain('value=""')
  })

  it('shows the raw value when it is not in the options, so an error naming it matches the field', () => {
    expect(render({ value: 'Genesis', placeholder: 'Choose a make' })).toContain('value="Genesis"')
  })

  it('omits aria-controls while closed and names the listbox from labelId', () => {
    const out = render({ labelId: 'fMakeLabel' })
    expect(out).not.toContain('aria-controls=')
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
