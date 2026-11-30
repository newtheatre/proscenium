// An extra figure (K4) that does not break down by the rows or the pivot is read only as its total,
// and its cells there are blank with a reason, never nought.
import { describe, expect, it } from 'vitest'
import { gather, readsFor } from '../../shared/plan'
import { layOut } from '../../shared/table'
import type { FigureAnswer, FigureColumn } from '../../shared/reports'

const figure = (id: string, by: string[], extra = false): FigureColumn => ({ kind: 'figure', id, label: id, unit: 'count', combine: 'sum', by, filters: [], readable: true, ...(extra ? { extra } : {}) })
const columns = [figure('sold', ['day', 'band']), figure('takings', ['band'], true)]
const ok = (rows: { keys: Record<string, string>, value: number }[]): FigureAnswer => ({ state: 'ok', rows, labels: {} })
const how = (rowsBy?: string, acrossBy?: string) => ({ rowsBy, acrossBy, name: (_: string, value: string) => ({ label: value, sortBy: value }), totalLabel: 'Total' })

describe('a figure that breaks down by less (K4)', () => {
  it('reads it by the keys it shares and as a total, never by the rest', () => {
    expect(readsFor(columns, 'day', undefined).filter(r => r.figure === 'takings')).toEqual([{ figure: 'takings', slot: 'total', by: [] }])
    expect(readsFor(columns, 'day', 'band').filter(r => r.figure === 'takings')).toEqual([{ figure: 'takings', slot: 'total', by: [] }, { figure: 'takings', slot: 'groupTotals', by: ['band'] }])
    expect(readsFor(columns, 'band', undefined).filter(r => r.figure === 'takings').map(r => r.slot)).toEqual(['total', 'rows'])
  })

  it('leaves its row cells blank with a reason and keeps its total and group totals', () => {
    const reads = readsFor(columns, 'day', 'band')
    const answers = reads.map((r): FigureAnswer => {
      if (r.slot === 'total') return ok([{ keys: {}, value: r.figure === 'sold' ? 5 : 900 }])
      if (r.slot === 'groupTotals') return ok([{ keys: { band: 'stalls' }, value: r.figure === 'sold' ? 5 : 900 }])
      if (r.slot === 'rowTotals') return ok([{ keys: { day: '2026-11-17' }, value: 5 }])
      return ok([{ keys: { day: '2026-11-17', band: 'stalls' }, value: 5 }])
    })
    const table = layOut(columns, gather(reads, answers), how('day', 'band'))
    expect(table.rows.map(r => r.key)).toEqual(['2026-11-17'])
    expect(table.rows[0]!.cells['1|stalls']).toEqual({ state: 'unavailable', reason: 'not-broken-down' })
    expect(table.rows[0]!.cells['1|']).toEqual({ state: 'unavailable', reason: 'not-broken-down' })
    expect(table.rows[0]!.cells['0|stalls']).toEqual({ state: 'ok', amounts: [{ value: 5 }] })
    expect(table.totals['1|stalls']).toEqual({ state: 'ok', amounts: [{ value: 900 }] })
    expect(table.totals['1|']).toEqual({ state: 'ok', amounts: [{ value: 900 }] })
    expect(table.hidden).toBe(0)
  })
})
