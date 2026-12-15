// Retention of issued invoices and bills (part 2, Erasure): their party's name, address and email are a
// legal record until invoicing.records.keep-for has run from the end of the finance year of issue, then
// the daily sweep anonymises them and drops the PDF that carries them. Drafts and younger records stay.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import sweep from '../../server/tasks/sweep-records'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'

const AUG_10_2033 = Date.UTC(2033, 7, 10, 12) // not-policy: a test's moment

async function record(state: string, issueOn: string): Promise<{ id: string, fileId: string }> {
  const id = newId('ivc')
  const fileId = newId('fil')
  await rows(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, alt_text, created_at)
    VALUES (?, ?, 'invoicing.invoice', ?, 'invoicing.pdf', 0, 'personal', 'application/pdf', 3, 'x', 'private', 'ready', NULL, 0)`, fileId, `files/${fileId}`, id)
  await rows(`INSERT INTO invoicing_invoices (id, direction, kind, number, bill_to_name, bill_to_address, bill_to_email, issue_on, due_on, posting_id, currency, state, pdf_file_id, created_at, updated_at)
    VALUES (?1, 'in', 'invoice', ?1, 'Priya Shah', '1 High Street', 'priya@example.org', ?2, ?2, ?1, 'GBP', ?3, ?4, 0, 0)`, id, issueOn, state, fileId)
  return { id, fileId }
}
const party = async (id: string) => (await rows<{ bill_to_name: string, bill_to_address: string, bill_to_email: string | null, pdf_file_id: string | null }>(
  'SELECT bill_to_name, bill_to_address, bill_to_email, pdf_file_id FROM invoicing_invoices WHERE id = ?', id))[0]
const fileState = async (id: string) => (await rows<{ state: string }>('SELECT state FROM core_files WHERE id = ?', id))[0]!.state

beforeAll(async () => {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { confirm: true })
    await unit.commit()
  })
  for (const id of ['finance', 'payments', 'invoicing']) await setModule(id, true)
})

describe('the records sweep', () => {
  it('anonymises a record whose finance year ended longer ago than keep-for, and leaves drafts and younger records', async () => {
    const old = await record('closed', '2026-11-24') // its year ended 31 July 2027; six years ran out on 31 July 2033
    const young = await record('open', '2027-08-05') // its year ends 31 July 2028
    const draft = await record('draft', '2026-11-24')
    setClock(AUG_10_2033)
    await inContext(async () => {
      const unit = createUnit()
      await (sweep as unknown as (u: unknown) => Promise<void>)(unit.view())
      await unit.commit()
    })
    expect(await party(old.id)).toEqual({ bill_to_name: 'Former member', bill_to_address: '', bill_to_email: null, pdf_file_id: null })
    expect(await fileState(old.fileId)).toBe('deleted')
    expect(await party(young.id)).toMatchObject({ bill_to_name: 'Priya Shah', bill_to_email: 'priya@example.org', pdf_file_id: young.fileId })
    expect(await fileState(young.fileId)).toBe('ready')
    expect(await party(draft.id)).toMatchObject({ bill_to_name: 'Priya Shah' })
  })
})
