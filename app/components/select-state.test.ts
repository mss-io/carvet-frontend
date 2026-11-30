import { describe, expect, it } from 'vitest'
import {
  filterOptions,
  keyToAction,
  moveActive,
  panelMaxHeight,
  panelPlacement,
  queryFromClosedInput,
  toggleOnInputClick,
  typeAheadIndex,
  typeAheadStart,
} from './select-state'

const opts = [
  { value: 'a', label: 'Acura' },
  { value: 'b', label: 'Alfa Romeo' },
  { value: 't', label: 'Toyota' },
]

describe('filterOptions', () => {
  it('filters by case-insensitive substring and returns all for blank query', () => {
    expect(filterOptions(opts, 'toy').map((o) => o.value)).toEqual(['t'])
    expect(filterOptions(opts, ' ROM ').map((o) => o.value)).toEqual(['b'])
    expect(filterOptions(opts, '  ')).toBe(opts)
    expect(filterOptions(opts, 'zzz')).toEqual([])
  })
})

describe('moveActive', () => {
  it('moves the active index with wrap, Home/End, and empty lists', () => {
    expect(moveActive(-1, 'next', 3)).toBe(0)
    expect(moveActive(-1, 'prev', 3)).toBe(2)
    expect(moveActive(2, 'next', 3)).toBe(0)
    expect(moveActive(0, 'prev', 3)).toBe(2)
    expect(moveActive(1, 'first', 3)).toBe(0)
    expect(moveActive(1, 'last', 3)).toBe(2)
    expect(moveActive(0, 'next', 0)).toBe(-1)
  })
})

describe('typeAheadIndex', () => {
  it('type-ahead finds the next label starting with the buffer, wrapping', () => {
    expect(typeAheadIndex(opts, 'a', -1)).toBe(0)
    expect(typeAheadIndex(opts, 'a', 0)).toBe(1)
    expect(typeAheadIndex(opts, 'a', 1)).toBe(0)
    expect(typeAheadIndex(opts, 'TO', 0)).toBe(2)
    expect(typeAheadIndex(opts, 'x', 0)).toBe(-1)
  })
})

describe('keyToAction', () => {
  it('maps keys to actions for closed, open, searchable and non-searchable', () => {
    const closed = { open: false, searchable: true, altKey: false }
    expect(keyToAction('ArrowDown', closed)).toBe('open')
    expect(keyToAction('ArrowUp', closed)).toBe('open')
    expect(keyToAction('Enter', closed)).toBe('none')
    expect(keyToAction(' ', closed)).toBe('none')
    expect(keyToAction(' ', { ...closed, searchable: false })).toBe('open')
    expect(keyToAction('Escape', closed)).toBe('none')
    const open = { open: true, searchable: true, altKey: false }
    expect(keyToAction('ArrowDown', open)).toBe('next')
    expect(keyToAction('ArrowUp', open)).toBe('prev')
    expect(keyToAction('Home', open)).toBe('none')
    expect(keyToAction('End', open)).toBe('none')
    expect(keyToAction('Home', { ...open, searchable: false })).toBe('first')
    expect(keyToAction('End', { ...open, searchable: false })).toBe('last')
    expect(keyToAction('Enter', open)).toBe('pick')
    expect(keyToAction('Escape', open)).toBe('close')
    expect(keyToAction('Tab', open)).toBe('close')
    expect(keyToAction('ArrowUp', { ...open, altKey: true })).toBe('close')
    expect(keyToAction(' ', { ...open, searchable: false })).toBe('pick')
  })
})

describe('panelPlacement', () => {
  it('opens above only when below is too short and above has more room', () => {
    expect(panelPlacement({ top: 100, bottom: 144 }, 800, 256)).toBe('below')
    expect(panelPlacement({ top: 600, bottom: 644 }, 800, 256)).toBe('above')
    expect(panelPlacement({ top: 50, bottom: 94 }, 200, 256)).toBe('below')
  })
})

describe('toggleOnInputClick', () => {
  it('keeps an open searchable panel open when the text is clicked, otherwise toggles', () => {
    expect(toggleOnInputClick(true, true)).toBe(false)
    expect(toggleOnInputClick(true, false)).toBe(true)
    expect(toggleOnInputClick(false, true)).toBe(true)
    expect(toggleOnInputClick(false, false)).toBe(true)
  })
})

describe('queryFromClosedInput', () => {
  it('drops the selected label when typing into a closed field appends to it', () => {
    expect(queryFromClosedInput('Toyotaa', 'Toyota')).toBe('a')
    expect(queryFromClosedInput('Toyota', 'Toyota')).toBe('')
    expect(queryFromClosedInput('b', 'Toyota')).toBe('b')
    expect(queryFromClosedInput('Hon', '')).toBe('Hon')
  })
})

describe('panelMaxHeight', () => {
  it('caps the panel to the room on its side, with a usable floor', () => {
    expect(panelMaxHeight({ top: 100, bottom: 144 }, 800, 'below', 256)).toBe(256)
    expect(panelMaxHeight({ top: 100, bottom: 144 }, 300, 'below', 256)).toBe(148)
    expect(panelMaxHeight({ top: 200, bottom: 244 }, 300, 'above', 256)).toBe(192)
    expect(panelMaxHeight({ top: 20, bottom: 64 }, 120, 'below', 256)).toBe(96)
  })
})

describe('keyToAction while typing ahead', () => {
  it('lets Enter submit the form when closed and treats Space as a letter mid type-ahead', () => {
    expect(keyToAction('Enter', { open: false, searchable: false, altKey: false })).toBe('none')
    expect(keyToAction(' ', { open: false, searchable: false, altKey: false, typing: true })).toBe('none')
    expect(keyToAction(' ', { open: true, searchable: false, altKey: false, typing: true })).toBe('none')
    expect(keyToAction(' ', { open: true, searchable: false, altKey: false, typing: false })).toBe('pick')
  })
})

describe('typeAheadStart', () => {
  it('searches from the start when nothing is selected, and keeps the current match while the buffer grows', () => {
    expect(typeAheadStart(-1, 1)).toBe(-1)
    expect(typeAheadStart(-1, 2)).toBe(-1)
    expect(typeAheadStart(3, 1)).toBe(3)
    expect(typeAheadStart(3, 2)).toBe(2)
  })
})
