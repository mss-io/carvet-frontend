import type { VehicleRecord } from '../../lib/types'

export interface CompareModelGroup {
  key: string
  make: string
  model: string
  searchText: string
  years: number[]
  byYear: Map<number, VehicleRecord[]>
}

export function buildCompareCatalog(cars: VehicleRecord[]): CompareModelGroup[] {
  const map = new Map<string, CompareModelGroup>()
  for (const r of cars) {
    const key = `${r.make}::${r.model}`
    let group = map.get(key)
    if (!group) {
      group = {
        key,
        make: r.make,
        model: r.model,
        searchText: `${r.make} ${r.model}`.toLowerCase(),
        years: [],
        byYear: new Map(),
      }
      map.set(key, group)
    }
    const list = group.byYear.get(r.year)
    if (list) {
      list.push(r)
    } else {
      group.byYear.set(r.year, [r])
      group.years.push(r.year)
    }
  }
  const groups = [...map.values()]
  for (const g of groups) {
    g.years.sort((a, b) => b - a)
  }
  groups.sort((a, b) => a.searchText.localeCompare(b.searchText))
  return groups
}

export function searchCompareCatalog(
  catalog: CompareModelGroup[],
  query: string,
  limit = 10,
): CompareModelGroup[] {
  const trimmed = query.trim().toLowerCase()
  if (trimmed.length < 2) return []
  const tokens = trimmed.split(/\s+/)
  const matches: { group: CompareModelGroup; rank: number }[] = []

  for (const group of catalog) {
    if (!tokens.every((t) => group.searchText.includes(t))) continue
    const startsFull = group.searchText.startsWith(trimmed) ? 0 : 1
    const startsModel = group.model.toLowerCase().startsWith(trimmed) ? 0 : 1
    matches.push({ group, rank: startsFull * 2 + startsModel })
  }

  matches.sort((a, b) => a.rank - b.rank || a.group.searchText.localeCompare(b.group.searchText))
  return matches.slice(0, limit).map((m) => m.group)
}
