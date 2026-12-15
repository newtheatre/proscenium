// TR-15 (privacy): a person's evidence files go into their data download, and erasure deletes them at
// once, including a file uploaded but never sent, while other people's files stay.
import { beforeEach, describe, expect, it } from 'vitest'
import { createUnit, nowMs, type Actor } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import exportFiles from '../../server/contributions/core.export-contributor/evidence-files'
import eraseFiles from '../../server/contributions/core.erasure-handler/evidence-files'
import { MANAGER, liveCourse, ready, req, someone, training } from './stage'

const CERTIFICATE = { kind: 'certificate', title: 'First aid at work', evidenceExpiry: 'required', evidenceFile: 'optional' }
const CERT = { issuer: 'St John Ambulance', reference: 'SJA-1234', issuedOn: '2026-01-10', expiresOn: '2029-01-10' }
const PDF = [37, 80, 68, 70, 45, 49]

async function upload(actor: Actor, courseId: string, stepId: string): Promise<{ evidenceId: string, fileId: string }> {
  const response = await training(new Request(`http://test/api/training/courses/${courseId}/steps/${stepId}/evidence-file?name=cert.pdf`, {
    method: 'POST',
    headers: { 'content-type': 'application/pdf', 'host': 'test', 'x-test-actor': JSON.stringify(actor) },
    body: new Uint8Array(PDF),
  }))
  const body = await response.json() as { evidenceId: string, fileId: string }
  await rows('UPDATE core_files SET state = \'ready\', media_type = \'application/pdf\' WHERE id = ?', body.fileId)
  return body
}
async function sent(person: Actor): Promise<{ courseId: string, evidenceId: string, fileId: string, stepId: string }> {
  const { courseId } = await liveCourse(await someone(MANAGER), [CERTIFICATE])
  const [step] = await rows<{ id: string }>('SELECT id FROM training_course_steps WHERE version_id = (SELECT live_version_id FROM training_courses WHERE id = ?)', courseId)
  const up = await upload(person, courseId, step!.id)
  const done = await req(person, 'POST', `/api/training/courses/${courseId}/evidence`, { stepId: step!.id, ...CERT, evidenceId: up.evidenceId, fileId: up.fileId })
  expect(done.status, JSON.stringify(done.body)).toBe(200)
  return { courseId, stepId: step!.id, ...up }
}

beforeEach(ready)

describe('evidence files and the person\'s data (TR-15)', () => {
  it('puts each evidence file the person sent into their download, and nobody else\'s', async () => {
    const person = await someone(['training.course.view'], 'Evidence sender')
    const mine = await sent(person)
    const other = await someone(['training.course.view'], 'Someone else')
    const parts = await inContext(() => exportFiles.export({ accountId: person.accountId!, emails: [] }))
    expect(parts).toEqual([{ path: `evidence/${mine.evidenceId}.pdf`, title: expect.stringContaining('Course'), bytes: new Uint8Array(PDF) }])
    expect(await inContext(() => exportFiles.export({ accountId: other.accountId!, emails: [] }))).toEqual([])
  })

  it('deletes the person\'s evidence files at erasure, sent or not, and leaves others\'', async () => {
    const person = await someone(['training.course.view'], 'Leaving')
    const mine = await sent(person)
    const unsent = await upload(person, mine.courseId, mine.stepId)
    const other = await someone(['training.course.view'], 'Staying')
    const theirs = await sent(other)
    await inContext(async () => {
      const unit = createUnit()
      await eraseFiles.erase(unit.view(), { accountId: person.accountId!, emails: [] })
      await unit.commit()
    })
    const state = async (id: string) => (await rows<{ state: string, purge_after: number | null }>('SELECT state, purge_after FROM core_files WHERE id = ?', id))[0]
    expect(await state(mine.fileId)).toEqual({ state: 'deleted', purge_after: expect.any(Number) })
    expect((await state(mine.fileId))!.purge_after).toBeLessThanOrEqual(nowMs())
    expect(await state(unsent.fileId)).toMatchObject({ state: 'deleted' })
    expect(await state(theirs.fileId)).toMatchObject({ state: 'ready' })
  })
})
