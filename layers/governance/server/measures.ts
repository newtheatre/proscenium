// GV-20's figures (core.measure): levels at the end of the period. Past states are not kept, so a
// figure answers only for a period that reaches today, with today's level, and never for a scope.
import { today } from '#kit'
import type { MeasureQuery, MeasureRow } from '#kit'
import { documentsByKind } from './health'

export const KIND = 'governance.document-kind'

export async function levelToday(query: MeasureQuery, rows: () => Promise<MeasureRow[]>): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  if (query.scope || query.to < await today()) return 'unsupported'
  return { rows: await rows() }
}

/** Documents lapsed or due, by kind when asked, else one total. */
export function documentRows(which: 'lapsed' | 'due', query: MeasureQuery): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  return levelToday(query, async () => {
    const kinds = await documentsByKind(which)
    if (query.by.includes(KIND)) return kinds.map(k => ({ keys: { [KIND]: k.kind }, value: k.n }))
    return [{ keys: {}, value: kinds.reduce((sum, k) => sum + k.n, 0) }]
  })
}
