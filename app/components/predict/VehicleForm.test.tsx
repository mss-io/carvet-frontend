import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { stats } from '../../lib/data'
import { buildFormOptions } from './meta-options'
import { DEFAULT_FORM_VALUES } from './picker-state'
import { VehicleForm } from './VehicleForm'

const options = buildFormOptions(null, stats)

const render = (overrides?: Partial<Parameters<typeof VehicleForm>[0]>) =>
  renderToString(
    <VehicleForm
      values={DEFAULT_FORM_VALUES}
      options={options}
      metaUnavailable={false}
      pending={false}
      fieldErrors={{}}
      formError={null}
      onChange={() => {}}
      onApplyHint={() => {}}
      onReset={() => {}}
      onSubmit={() => {}}
      {...overrides}
    />,
  ).replace(/<!-- -->/g, '')

describe('VehicleForm', () => {
  it('shows Estimating while pending and Predict when idle', () => {
    expect(render({ pending: true })).toContain('Estimating…')
    expect(render({ pending: false })).toContain('Predict')
  })

  it('renders a Reset button and controlled text numeric inputs for year and engine size', () => {
    const out = render()
    expect(out).toContain('>Reset</button>')
    expect(out).toMatch(/id="fYear"[^>]*type="text"[^>]*inputMode="numeric"/)
    expect(out).not.toMatch(/id="fYear"[^>]*maxLength=/)
    expect(out).toMatch(/id="fEngine"[^>]*type="text"[^>]*inputMode="decimal"/)
  })

  it('renders inline field errors, Use <hint> button, and meta fallback notice', () => {
    const out = render({
      metaUnavailable: true,
      fieldErrors: {
        make: { field: 'make', message: "Unknown make 'toyota'. Did you mean 'Toyota'?", hint: 'Toyota' },
      },
    })
    expect(out).toContain('Live vehicle options are unavailable right now; using cached lists.')
    expect(out).toContain('Use Toyota')
    expect(out).toContain('aria-invalid="true"')
  })
})
