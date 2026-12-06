// A record's history panel folds the system's follow-on changes, so a person's change is not buried.
import { describe, expect, it } from 'vitest'
import { foldSystemRuns, type RecordHistoryEntry } from '../../app/utils/history'

const entry = (who: string | null, at: number): RecordHistoryEntry => ({ at, who, kind: 'route', action: 'update', ability: null, detail: {}, changes: [] })

describe('foldSystemRuns', () => {
  it('folds two or more changes by the system in a row into one line, keeping their order', () => {
    const lines = foldSystemRuns([entry(null, 5), entry(null, 4), entry(null, 3), entry('Sam', 2), entry(null, 1)])
    expect(lines.map(l => l.kind)).toEqual(['system', 'entry', 'entry'])
    expect(lines[0]).toMatchObject({ kind: 'system', key: 'system-0', entries: [{ index: 0 }, { index: 1 }, { index: 2 }] })
    expect(lines[1]).toMatchObject({ kind: 'entry', index: 3, entry: { who: 'Sam' } })
  })
  it('leaves a single change by the system, and people\'s changes, as they are', () => {
    expect(foldSystemRuns([entry('Sam', 2), entry(null, 1), entry('Ann', 0)]).map(l => l.kind)).toEqual(['entry', 'entry', 'entry'])
    expect(foldSystemRuns([])).toEqual([])
  })
  it('folds each run apart when a person\'s change sits between them', () => {
    const lines = foldSystemRuns([entry(null, 5), entry(null, 4), entry('Sam', 3), entry(null, 2), entry(null, 1)])
    expect(lines.map(l => l.kind === 'system' ? l.entries.length : 'person')).toEqual([2, 'person', 2])
  })
})
