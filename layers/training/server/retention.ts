// Retention (part 2): past its period an ended record, the sign-offs it lists, and old places and quiz
// attempts move to the one anonymous account with their notes gone, so counts hold; evidence goes once its training ends.
import { all, nowMs, useSetting, type UnitView } from '#kit'
import { ANONYMOUS_ACCOUNT, ERASED } from '#kit/db'

const SECOND = 1000 // not-policy: milliseconds in a second
const BATCH = 200 // not-policy: one run's share; the next run takes the rest
const REDACT = `'${ERASED.redact}'`
const redacted = (c: string) => `${c} = CASE WHEN ${c} IS NULL THEN NULL ELSE ${REDACT} END`
const share = (ids: string[]) => JSON.stringify(ids)
const IN_SHARE = (param: string) => `(SELECT value FROM json_each(${param}))`
const ANON = `'${ANONYMOUS_ACCOUNT}'`

// ?1 is now. A record is past its date only once it is no longer current, whatever the column says.
const DUE_RECORDS = `SELECT r.id FROM training_records r WHERE r.retention_due_at <= ?1 AND (r.status <> 'awarded' OR r.expires_at <= ?1)
  AND r.account_id <> ${ANON} ORDER BY r.retention_due_at, r.id LIMIT ${BATCH}` // exact-account: the one anonymous account, never merged
// A sign-off a current record still lists stays with its person.
const STILL_COUNTED = `EXISTS (SELECT 1 FROM training_records c, json_each(c.sign_off_ids) k WHERE c.course_id = training_sign_offs.course_id
  AND c.status = 'awarded' AND (c.expires_at IS NULL OR c.expires_at > ?2) AND c.account_id <> ${ANON} AND k.value = training_sign_offs.id)` // exact-account: the one anonymous account, never merged

/** Detaches a share of the ended records past their date, with the sign-offs they list, from their person. */
export async function sweepRecords(unit: UnitView, at: number): Promise<number> {
  const ids = (await all<{ id: string }>(DUE_RECORDS, at)).map(r => r.id)
  if (!ids.length) return 0
  unit.add({
    sql: `UPDATE training_sign_offs SET account_id = ${ANON}, ${redacted('note')}
      WHERE account_id <> ${ANON} AND id IN (SELECT j.value FROM training_records r, json_each(r.sign_off_ids) j WHERE r.id IN ${IN_SHARE('?1')}) AND NOT ${STILL_COUNTED}`, // exact-account: the one anonymous account, never merged
    params: [share(ids), at],
  })
  unit.add({
    sql: `UPDATE training_records SET account_id = ${ANON}, ${redacted('direct_reason')}, ${redacted('revoke_note')}, updated_at = ?1 WHERE id IN ${IN_SHARE('?2')}`,
    params: [at, share(ids)],
  })
  unit.audit(ids.map(id => ({ action: 'update' as const, record: ['training.record', id] as const, detail: { retention: 'anonymised' } })))
  return ids.length
}

// The records listing a sign-off of evidence e, and when each stopped being current (null while it is).
const LISTING = `FROM training_sign_offs s
  JOIN training_records r ON r.course_id = s.course_id AND EXISTS (SELECT 1 FROM json_each(r.sign_off_ids) j WHERE j.value = s.id)
  WHERE s.evidence_id = e.id`
const ENDED = 'CASE WHEN r.status = \'awarded\' THEN r.expires_at ELSE r.ended_at END'
// ?1 is the latest end that is long enough ago. A sign-off keeps its evidence's row, so that is anonymised.
const DUE_ANONYMISE = `SELECT e.id FROM training_evidence e WHERE e.anonymised_at IS NULL AND EXISTS (SELECT 1 ${LISTING})
  AND NOT EXISTS (SELECT 1 ${LISTING} AND (${ENDED} IS NULL OR ${ENDED} > ?1)) ORDER BY e.id LIMIT ${BATCH}`
const DUE_DELETE = `SELECT e.id FROM training_evidence e WHERE e.state IN ('rejected', 'withdrawn') AND e.updated_at <= ?1
  AND NOT EXISTS (SELECT 1 FROM training_sign_offs s WHERE s.evidence_id = e.id) ORDER BY e.id LIMIT ${BATCH}`
// The issuer and statement are required of their kind, so they keep a marker; the issue day stays.
const CLEARED = ['reference', 'expires_on', 'qualification', 'organisation', 'done_from', 'done_to', 'link_url', 'referee', 'file_id']
const MARKED = ['issuer', 'statement', 'reject_reason']

function dropFiles(unit: UnitView, at: number, ids: string[]): void {
  unit.add({
    sql: `UPDATE core_files SET state = 'deleted', deleted_at = ?1, purge_after = ?1 WHERE state IN ('pending', 'ready', 'rejected')
      AND id IN (SELECT file_id FROM training_evidence WHERE file_id IS NOT NULL AND id IN ${IN_SHARE('?2')})`,
    params: [at, share(ids)],
  })
}

/** Anonymises signed-off evidence and deletes evidence that earned nothing, once each is past its date. */
export async function sweepEvidence(unit: UnitView, at: number): Promise<number> {
  const cut = at - (await useSetting('training.retention.evidence') as number) * SECOND
  const anonymise = (await all<{ id: string }>(DUE_ANONYMISE, cut)).map(r => r.id)
  const remove = (await all<{ id: string }>(DUE_DELETE, cut)).map(r => r.id)
  if (!anonymise.length && !remove.length) return 0
  const both = [...anonymise, ...remove]
  dropFiles(unit, at, both)
  unit.add({
    sql: `UPDATE training_evidence SET account_id = ${ANON}, ${CLEARED.map(c => `${c} = NULL`).join(', ')}, ${MARKED.map(redacted).join(', ')}, anonymised_at = ?1, updated_at = ?1 WHERE id IN ${IN_SHARE('?2')}`,
    params: [at, share(anonymise)],
  })
  unit.add({ sql: `DELETE FROM training_evidence WHERE id IN ${IN_SHARE('?1')}`, params: [share(remove)] })
  unit.audit([
    ...anonymise.map(id => ({ action: 'update' as const, record: ['training.evidence', id] as const, detail: { retention: 'anonymised' } })),
    ...remove.map(id => ({ action: 'delete' as const, record: ['training.evidence', id] as const, detail: { retention: 'deleted' } })),
  ])
  return both.length
}

// ?1 is the cut. A place or attempt that a sign-off still with its person points to stays with them.
const KEPT = (column: string, id: string) => `EXISTS (SELECT 1 FROM training_sign_offs k WHERE k.${column} = ${id} AND k.account_id <> ${ANON})` // exact-account: the one anonymous account, never merged
const DUE_PLACES = `SELECT p.id, p.session_id AS sessionId FROM training_session_places p JOIN training_sessions s ON s.id = p.session_id
  WHERE s.ends_at <= ?1 AND p.account_id <> ${ANON} AND NOT ${KEPT('place_id', 'p.id')} ORDER BY p.id LIMIT ${BATCH}` // exact-account: the one anonymous account, never merged
const DUE_ATTEMPTS = `SELECT a.id, a.course_id AS courseId FROM training_quiz_attempts a
  WHERE a.created_at <= ?1 AND a.account_id <> ${ANON} AND NOT ${KEPT('attempt_id', 'a.id')} ORDER BY a.id LIMIT ${BATCH}` // exact-account: the one anonymous account, never merged
const DUE_TRAINERS = `SELECT t.rowid AS id, t.session_id AS sessionId FROM training_session_trainers t JOIN training_sessions s ON s.id = t.session_id
  WHERE s.ends_at <= ?1 AND t.account_id <> ${ANON} ORDER BY t.rowid LIMIT ${BATCH}` // exact-account: the one anonymous account, never merged
const DUE_PROGRESS = `SELECT rowid AS id FROM training_lesson_progress WHERE reached_at <= ?1 AND account_id <> ${ANON} ORDER BY rowid LIMIT ${BATCH}` // exact-account: the one anonymous account, never merged

function counted(rows: Record<string, string>[], key: string): { id: string, n: number }[] {
  const by = new Map<string, number>()
  for (const row of rows) by.set(row[key]!, (by.get(row[key]!) ?? 0) + 1)
  return [...by].map(([id, n]) => ({ id, n }))
}

/** Detaches a share of the places, quiz attempts, trainers and lesson progress past training.retention.attendance. */
export async function sweepAttendance(unit: UnitView, at: number): Promise<number> {
  const cut = at - (await useSetting('training.retention.attendance') as number) * SECOND
  const places = await all<{ id: string, sessionId: string }>(DUE_PLACES, cut)
  const attempts = await all<{ id: string, courseId: string }>(DUE_ATTEMPTS, cut)
  const trainers = await all<{ id: string, sessionId: string }>(DUE_TRAINERS, cut)
  const progress = await all<{ id: string }>(DUE_PROGRESS, cut)
  const ids = (list: { id: string }[]) => share(list.map(r => r.id))
  if (places.length) unit.add({ sql: `UPDATE training_session_places SET account_id = ${ANON}, ${redacted('note')}, updated_at = ?1 WHERE id IN ${IN_SHARE('?2')}`, params: [at, ids(places)] })
  if (attempts.length) unit.add({ sql: `UPDATE training_quiz_attempts SET account_id = ${ANON}, ${redacted('note')} WHERE id IN ${IN_SHARE('?1')}`, params: [ids(attempts)] })
  if (trainers.length) unit.add({ sql: `UPDATE training_session_trainers SET account_id = ${ANON} WHERE rowid IN ${IN_SHARE('?1')}`, params: [ids(trainers)] })
  if (progress.length) unit.add({ sql: `UPDATE training_lesson_progress SET account_id = ${ANON} WHERE rowid IN ${IN_SHARE('?1')}`, params: [ids(progress)] })
  unit.audit([
    ...counted(places, 'sessionId').map(({ id, n }) => ({ action: 'update' as const, record: ['training.session', id] as const, detail: { retention: 'anonymised', places: n } })),
    ...counted(trainers, 'sessionId').map(({ id, n }) => ({ action: 'update' as const, record: ['training.session', id] as const, detail: { retention: 'anonymised', trainers: n } })),
    ...counted(attempts, 'courseId').map(({ id, n }) => ({ action: 'update' as const, record: ['training.course', id] as const, detail: { retention: 'anonymised', attempts: n } })),
    ...progress.length ? [{ action: 'update' as const, detail: { retention: 'anonymised', lessonProgress: progress.length } }] : [],
  ])
  return places.length + attempts.length + trainers.length + progress.length
}

/** The daily sweep's whole work, for the task. */
export async function sweepRetention(unit: UnitView, at = nowMs()): Promise<void> {
  await sweepRecords(unit, at)
  await sweepEvidence(unit, at)
  await sweepAttendance(unit, at)
}
