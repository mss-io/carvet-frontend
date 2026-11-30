import { describe, expect, it } from 'vitest'
import { GLOSSARY, VEHICLE_CLASS_LEGEND } from './glossary'

describe('glossary', () => {
  it('has exact help copy with no em-dashes', () => {
    expect(GLOSSARY.combined).toBe('Combined = a blend of city (55%) and highway (45%) driving, in L/100 km. Lower is better.')
    expect(GLOSSARY.co2).toBe('Tailpipe CO₂ emissions in grams per km driven. Lower is better.')
    expect(VEHICLE_CLASS_LEGEND).toBe('e.g. Two-seater · Compact · SUV · Pickup · Minivan')
    for (const s of [...Object.values(GLOSSARY), VEHICLE_CLASS_LEGEND]) expect(s).not.toContain('—')
  })
})
