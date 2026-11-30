// Retention (part 2; TR-15, retention-sweep): ended training records and the sign-offs they list move to
// the one anonymous account on the due date, and evidence goes once the training it earned has ended.
import { beforeEach, describe, expect, it } from 'vitest'
import { advanceClock, changeSetting, createUnit, newId, nowMs, type Actor } from '#kit'
import { ANONYMOUS_ACCOUNT } from '#kit/db'
import { inContext, rows } from '../../../../tests/integration/helpers'
import sweep from '../../server/tasks/sweep-retention'
import { DAY, MANAGER, liveCourse, ready, req, someone, today, training } from './stage'

const VERIFIER = [...MANAGER, 'training.evidence.verify']
const CERTIFICATE = { kind: 'certificate', title: 'First aid at work', evidenceExpiry: 'required', evidenceFile: 'optional' }
const CERT = { issuer: 'St John Ambulance', reference: 'SJA-1234', issuedOn: '2026-01-10', expiresOn: '2029-01-10' }
const REMOVED = '[removed]'

async function setting(key: string, days: number): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, days * 86_400, { reason: 'test', confirm: true })
    await unit.commit()
  })
}

async function runSweep(): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await sweep(unit.view(), { dueAt: nowMs() })
    await unit.commit()
  })
}

beforeEach(async () => {
  await ready()
  await setting('training.retention.evidence', 10)
  await setting('training.retention.records', 30)
})

const fresh = (actor: Actor): Actor => ({ ...actor, reassertedAt: nowMs() }) as Actor

describe('ended training records (retention-sweep)', () => {
  it('moves an ended record and the sign-offs it lists to the anonymous account on the due date, not a day before', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await liveCourse(manager)
    const gone = await someone([], 'Gail Gone')
    const kept = await someone([], 'Kit Kept')
    const signed = await req(manager, 'POST', `/api/training/courses/${courseId}/sign-offs`, { accountId: gone.accountId, stepId: stepIds[0], occurredOn: today, note: 'Confident on the fly floor' })
    const current = await req(manager, 'POST', `/api/training/courses/${courseId}/sign-offs`, { accountId: kept.accountId, stepId: stepIds[0], occurredOn: today, note: 'Steady hands' })
    expect((await req(manager, 'POST', `/api/training/records/${signed.body.recordId}/revoke`, { code: 'left', note: 'Moved away' })).status).toBe(200)

    const record = async (id: string) => (await rows<{ account_id: string, status: string, revoke_note: string | null }>('SELECT account_id, status, revoke_note FROM training_records WHERE id = ?', id))[0]
    const signOff = async (id: string) => (await rows<{ account_id: string, note: string | null }>('SELECT account_id, note FROM training_sign_offs WHERE id = (SELECT json_extract(sign_off_ids, \'$[0]\') FROM training_records WHERE id = ?)', id))[0]

    advanceClock(29 * DAY)
    await runSweep()
    expect(await record(signed.body.recordId)).toEqual({ account_id: gone.accountId, status: 'revoked', revoke_note: 'Moved away' })
    expect(await signOff(signed.body.recordId)).toEqual({ account_id: gone.accountId, note: 'Confident on the fly floor' })

    advanceClock(DAY + 1000)
    await runSweep()
    await runSweep()
    expect(await record(signed.body.recordId)).toEqual({ account_id: ANONYMOUS_ACCOUNT, status: 'revoked', revoke_note: REMOVED })
    expect(await signOff(signed.body.recordId)).toEqual({ account_id: ANONYMOUS_ACCOUNT, note: REMOVED })
    expect(await rows('SELECT 1 FROM training_records WHERE account_id = ?', gone.accountId)).toEqual([])
    expect(await rows('SELECT 1 FROM training_records WHERE course_id = ?', courseId)).toHaveLength(2)
    expect(await record(current.body.recordId)).toMatchObject({ account_id: kept.accountId, status: 'awarded' })
    expect(await signOff(current.body.recordId)).toEqual({ account_id: kept.accountId, note: 'Steady hands' })
    expect(await rows('SELECT 1 FROM core_audit WHERE record_type = \'training.record\' AND record_id = ? AND action = \'update\'', signed.body.recordId)).toHaveLength(1)
  })

  it('moves several people\'s lapsed records of one course, which all still read as awarded', async () => {
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await liveCourse(manager, undefined, { validFor: 60 * 86_400 })
    const people = [await someone([], 'Lou Lapsed'), await someone([], 'Mo Lapsed')]
    for (const p of people) await req(manager, 'POST', `/api/training/courses/${courseId}/sign-offs`, { accountId: p.accountId, stepId: stepIds[0], occurredOn: today })
    advanceClock(91 * DAY)
    await runSweep()
    expect(await rows('SELECT account_id, status FROM training_records WHERE course_id = ?', courseId))
      .toEqual([{ account_id: ANONYMOUS_ACCOUNT, status: 'awarded' }, { account_id: ANONYMOUS_ACCOUNT, status: 'awarded' }])
  })
})

async function upload(actor: Actor, courseId: string, stepId: string): Promise<{ evidenceId: string, fileId: string }> {
  const response = await training(new Request(`http://test/api/training/courses/${courseId}/steps/${stepId}/evidence-file?name=cert.pdf`, {
    method: 'POST',
    headers: { 'content-type': 'application/pdf', 'host': 'test', 'x-test-actor': JSON.stringify(actor) },
    body: new Uint8Array([37, 80, 68, 70]),
  }))
  const body = await response.json() as { evidenceId: string, fileId: string }
  await rows('UPDATE core_files SET state = \'ready\' WHERE id = ?', body.fileId)
  return body
}

describe('evidence', () => {
  it('takes the details and file of signed-off evidence once its training has ended long enough, keeping the row the sign-off needs', async () => {
    const manager = await someone(VERIFIER)
    const { courseId } = await liveCourse(manager, [CERTIFICATE])
    const [step] = await rows<{ id: string }>('SELECT id FROM training_course_steps WHERE version_id = (SELECT live_version_id FROM training_courses WHERE id = ?)', courseId)
    const person = await someone(['training.course.view'])
    const up = await upload(person, courseId, step!.id)
    const sent = await req(person, 'POST', `/api/training/courses/${courseId}/evidence`, { stepId: step!.id, ...CERT, evidenceId: up.evidenceId, fileId: up.fileId })
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    const verified = await req(manager, 'POST', `/api/training/evidence/${sent.body.evidenceId}/verify`, {})
    expect((await req(manager, 'POST', `/api/training/records/${verified.body.recordId}/revoke`, { code: 'left', note: 'Moved away' })).status).toBe(200)

    const evidence = async () => (await rows<{ issuer: string | null, reference: string | null, issued_on: string | null, file_id: string | null, state: string, anonymised_at: number | null }>(
      'SELECT issuer, reference, issued_on, file_id, state, anonymised_at FROM training_evidence WHERE id = ?', sent.body.evidenceId))[0]
    advanceClock(9 * DAY)
    await runSweep()
    expect(await evidence()).toMatchObject({ issuer: 'St John Ambulance', file_id: up.fileId, anonymised_at: null })

    advanceClock(DAY + 1000)
    await runSweep()
    expect(await evidence()).toMatchObject({ issuer: REMOVED, reference: null, issued_on: '2026-01-10', file_id: null, state: 'verified', anonymised_at: nowMs() })
    expect(await rows('SELECT account_id FROM training_evidence WHERE id = ?', sent.body.evidenceId)).toEqual([{ account_id: ANONYMOUS_ACCOUNT }])
    expect(await rows('SELECT state FROM core_files WHERE id = ?', up.fileId)).toEqual([{ state: 'deleted' }])
    expect(await rows('SELECT 1 FROM training_sign_offs WHERE evidence_id = ?', sent.body.evidenceId)).toHaveLength(1)
    expect((await req(fresh(person), 'GET', '/api/training/me/evidence')).body.evidence).toEqual([])
  })

  it('deletes evidence turned down or withdrawn once its time is up, and keeps what still counts', async () => {
    const manager = await someone(VERIFIER)
    const { courseId } = await liveCourse(manager, [CERTIFICATE])
    const [step] = await rows<{ id: string }>('SELECT id FROM training_course_steps WHERE version_id = (SELECT live_version_id FROM training_courses WHERE id = ?)', courseId)
    const person = await someone(['training.course.view'])
    const turnedDown = await req(person, 'POST', `/api/training/courses/${courseId}/evidence`, { stepId: step!.id, ...CERT })
    expect((await req(manager, 'POST', `/api/training/evidence/${turnedDown.body.evidenceId}/reject`, { reason: 'The photo is unreadable.' })).status).toBe(200)
    const counts = await req(person, 'POST', `/api/training/courses/${courseId}/evidence`, { stepId: step!.id, ...CERT })
    expect((await req(manager, 'POST', `/api/training/evidence/${counts.body.evidenceId}/verify`, {})).status).toBe(200)

    advanceClock(9 * DAY)
    await runSweep()
    expect(await rows('SELECT 1 FROM training_evidence WHERE id = ?', turnedDown.body.evidenceId)).toHaveLength(1)
    advanceClock(DAY + 1000)
    await runSweep()
    expect(await rows('SELECT 1 FROM training_evidence WHERE id = ?', turnedDown.body.evidenceId)).toEqual([])
    expect(await rows('SELECT issuer, anonymised_at FROM training_evidence WHERE id = ?', counts.body.evidenceId)).toEqual([{ issuer: 'St John Ambulance', anonymised_at: null }])
    expect(await rows('SELECT 1 FROM core_audit WHERE record_type = \'training.evidence\' AND record_id = ? AND action = \'delete\'', turnedDown.body.evidenceId)).toHaveLength(1)
  })
})

describe('old attendance (retention-sweep)', () => {
  it('moves places and quiz attempts past their period to the anonymous account, with trainers and lesson progress', async () => {
    await setting('training.retention.attendance', 30)
    const manager = await someone(MANAGER)
    const { courseId, stepIds } = await liveCourse(manager)
    const [version] = await rows<{ id: string }>('SELECT live_version_id AS id FROM training_courses WHERE id = ?', courseId)
    const [first, second, signed] = [await someone([], 'Ann Old'), await someone([], 'Bo Old'), await someone([], 'Cy Counted')]
    const at = nowMs()
    const session = newId('tses')
    await rows(`INSERT INTO training_sessions (id, course_id, version_id, starts_at, ends_at, capacity, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 10, 'published', ?, ?, ?)`, session, courseId, version!.id, at - 2 * 3_600_000, at - 3_600_000, manager.accountId, at, at)
    const place = async (who: Actor, note: string | null) => {
      const id = newId('tplc')
      await rows('INSERT INTO training_session_places (id, session_id, account_id, state, counted, added_by, note, created_at, updated_at) VALUES (?, ?, ?, \'attended\', 1, ?, ?, ?, ?)', id, session, who.accountId, manager.accountId, note, at, at)
      return id
    }
    const places = [await place(first, 'Came late'), await place(second, null), await place(signed, null)]
    await rows('INSERT INTO training_sign_offs (id, account_id, course_id, step_id, kind, occurred_on, place_id, created_at) VALUES (?, ?, ?, ?, \'attendance\', ?, ?, ?)', newId('tsof'), signed.accountId, courseId, stepIds[0], today, places[2], at)
    for (const who of [manager, second]) await rows('INSERT INTO training_session_trainers (session_id, account_id, created_at) VALUES (?, ?, ?)', session, who.accountId, at)
    const attempt = newId('tqat')
    await rows('INSERT INTO training_quiz_attempts (id, account_id, course_id, step_id, kind, allowed_by, note, created_at) VALUES (?, ?, ?, ?, \'allowance\', ?, ?, ?)', attempt, first.accountId, courseId, stepIds[0], manager.accountId, 'One more try after the fire alarm', at)
    const section = newId('tlsc')
    await rows('INSERT INTO training_lesson_sections (id, step_id, position, kind, title, created_at, updated_at) VALUES (?, ?, 1, \'content\', \'Read this\', ?, ?)', section, stepIds[0], at, at)
    for (const who of [first, second]) await rows('INSERT INTO training_lesson_progress (account_id, section_id, step_id, reached_at) VALUES (?, ?, ?, ?)', who.accountId, section, stepIds[0], at)

    advanceClock(29 * DAY)
    await runSweep()
    expect(await rows('SELECT account_id FROM training_session_places WHERE id = ?', places[0])).toEqual([{ account_id: first.accountId }])

    advanceClock(DAY + 1000)
    await runSweep()
    expect(await rows('SELECT account_id, note, state FROM training_session_places WHERE session_id = ? ORDER BY account_id = ? DESC, id', session, signed.accountId)).toEqual([
      { account_id: signed.accountId, note: null, state: 'attended' },
      ...[places[0], places[1]].sort().map(id => ({ account_id: ANONYMOUS_ACCOUNT, note: id === places[0] ? REMOVED : null, state: 'attended' })),
    ])
    expect(await rows('SELECT places_taken FROM training_sessions WHERE id = ?', session)).toEqual([{ places_taken: 3 }])
    expect(await rows('SELECT account_id, note FROM training_quiz_attempts WHERE id = ?', attempt)).toEqual([{ account_id: ANONYMOUS_ACCOUNT, note: REMOVED }])
    const anonymous = [{ account_id: ANONYMOUS_ACCOUNT }, { account_id: ANONYMOUS_ACCOUNT }]
    expect(await rows('SELECT account_id FROM training_session_trainers WHERE session_id = ?', session)).toEqual(anonymous)
    expect(await rows('SELECT account_id FROM training_lesson_progress WHERE section_id = ?', section)).toEqual(anonymous)
    expect(await rows('SELECT action FROM core_audit WHERE record_type = \'training.session\' AND record_id = ?', session)).toEqual([{ action: 'update' }, { action: 'update' }])
    advanceClock(DAY)
    await runSweep()
    expect(await rows('SELECT count(*) AS n FROM core_audit WHERE record_type = \'training.session\' AND record_id = ?', session)).toEqual([{ n: 2 }])
  })
})
