// What the console shows of programme imports (C-63): the list with each one's state, and one
// import with its preview, mapping, the choices for mapping and what undo would be refused for.
import { all, first } from '#kit'
import type { ImportKind, ImportMapping, ImportState, ImportSummary, ImportView } from '../../../shared/programme-import'
import { importRow, spacesOpen } from './service'
import { undoBlockers } from './apply'

export interface ImportListed {
  id: string
  kind: ImportKind
  state: ImportState
  season: string
  createdAt: number
  counts: Pick<ImportSummary, 'total' | 'new' | 'updated'>
}

const LISTED = 100 // not-policy: imports are rare; the newest hundred is everything a theatre has

export async function listImports(): Promise<ImportListed[]> {
  const rows = await all<{ id: string, kind: ImportKind, state: ImportState, season: string, created_at: number, summary: string }>(
    `SELECT i.id, i.kind, i.state, s.name AS season, i.created_at, i.summary FROM core_imports i JOIN core_seasons s ON s.id = i.season_id ORDER BY i.created_at DESC, i.id DESC LIMIT ${LISTED}`)
  return rows.map((r) => {
    const { total, new: made, updated } = JSON.parse(r.summary) as ImportSummary
    return { id: r.id, kind: r.kind, state: r.state, season: r.season, createdAt: r.created_at, counts: { total, new: made, updated } }
  })
}

export async function importView(id: string): Promise<ImportView> {
  const row = await importRow(id)
  const season = (await first<{ name: string }>('SELECT name FROM core_seasons WHERE id = ?', row.season_id))!
  const collection = row.collection_id ? await first<{ id: string, name: string }>('SELECT id, name FROM core_collections WHERE id = ?', row.collection_id) : null
  const made = (await first<{ productions: number, performances: number }>(
    'SELECT (SELECT count(*) FROM core_productions WHERE import_id = ?1) AS productions, (SELECT count(*) FROM core_performances WHERE import_id = ?1) AS performances', id))!
  const kept = !!row.file_id && !!await first('SELECT 1 FROM core_files WHERE id = ? AND state = \'ready\' AND (expires_at IS NULL OR expires_at > ?)', row.file_id, Date.now())
  return {
    id, kind: row.kind, state: row.state, sourceUrl: row.source_url, season: { id: row.season_id, name: season.name }, collection,
    done: row.done, failure: row.failure, createdAt: row.created_at, appliedAt: row.applied_at, undoneAt: row.undone_at, fileKept: kept,
    mapping: JSON.parse(row.mapping) as ImportMapping, summary: JSON.parse(row.summary) as ImportSummary, made,
    blockers: row.state === 'applied' || row.state === 'failed' ? await undoBlockers(id) : [],
    options: {
      spaces: (await spacesOpen()).map(s => ({ value: s.id, label: s.venue === s.name ? s.name : `${s.venue}, ${s.name}` })),
      categories: (await all<{ id: string, label: string }>('SELECT id, label FROM core_terms WHERE vocabulary_key = \'core.production-category\' AND retired_at IS NULL AND merged_into_id IS NULL ORDER BY sort, lower(label)')).map(t => ({ value: t.id, label: t.label })),
      collections: (await all<{ id: string, name: string }>('SELECT id, name FROM core_collections WHERE state <> \'archived\' AND (season_id IS NULL OR season_id = ?) ORDER BY lower(name)', row.season_id)).map(c => ({ value: c.id, label: c.name })),
    },
  }
}
