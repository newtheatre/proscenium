// A person party follows its account on merge (part 2): the older row survives under the survivor's
// id with the newer's terms filling its empty ones, invoices move, and undo parts them again.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, type MergeRef, type UnitView } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import handler from '../../server/contributions/core.merge-handler/parties'
import { partyTerms } from '../../server/parties'

const NOV_30 = Date.UTC(2026, 10, 30, 12)
const DAY = 86_400_000 // not-policy: a test's day

const run = <T>(fn: (unit: UnitView) => Promise<T>) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})

async function account(): Promise<string> {
  const id = newId('acc')
  await rows("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Ada Hirer', 'staff', ?)", id, NOV_30)
  return id
}
async function party(accountId: string, at: number, terms: { termsDays?: number | null, reference?: string, note?: string }): Promise<string> {
  const id = newId('ivp')
  await rows(`INSERT INTO invoicing_parties (id, party_module, party_id, account_id, terms_days, standing_reference, note, created_at, updated_at)
    VALUES (?, 'core', ?, ?, ?, ?, ?, ?, ?)`, id, accountId, accountId, terms.termsDays ?? null, terms.reference ?? '', terms.note ?? '', at, at)
  return id
}
async function invoice(accountId: string): Promise<string> {
  const id = newId('ivc')
  await rows(`INSERT INTO invoicing_invoices (id, direction, kind, party_module, party_id, party_account_id, bill_to_name, currency, created_at, updated_at)
    VALUES (?, 'in', 'invoice', 'core', ?, ?, 'Ada Hirer', 'GBP', ?, ?)`, id, accountId, accountId, NOV_30, NOV_30)
  return id
}
async function merge(survivorId: string, mergedAccountId: string): Promise<MergeRef> {
  const id = newId('mrg')
  await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivorId, mergedAccountId)
  await rows("INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, 'staff', ?, ?, ?)", id, survivorId, mergedAccountId, survivorId, NOV_30, NOV_30 + 30 * DAY)
  return { mergeId: id, survivorId, mergedAccountId }
}
const partyOf = async (id: string) => (await rows<{ party_id: string }>('SELECT party_id FROM invoicing_parties WHERE id = ?', id))[0]!.party_id
const invoiceParty = async (id: string) => (await rows<{ party_id: string }>('SELECT party_id FROM invoicing_invoices WHERE id = ?', id))[0]!.party_id
const termsOf = (accountId: string) => inContext(() => partyTerms('core', accountId))

beforeAll(async () => {
  for (const id of ['finance', 'payments', 'invoicing']) await setModule(id, true)
})

describe('a person party on merge', () => {
  it('moves the merged-away row and invoices to the survivor, and back on undo', async () => {
    const [keep, lose] = [await account(), await account()]
    const row = await party(lose, NOV_30, { termsDays: 14, reference: 'PO 7781' })
    const inv = await invoice(lose)
    const ref = await merge(keep, lose)
    await run(unit => handler.merge(unit, ref))
    expect(await termsOf(keep)).toMatchObject({ termsDays: 14, standingReference: 'PO 7781' })
    expect(await invoiceParty(inv)).toBe(keep)
    await run(unit => handler.merge(unit, ref))
    expect(await partyOf(row)).toBe(keep)

    await run(async unit => handler.undo!(unit, ref))
    expect(await partyOf(row)).toBe(lose)
    expect(await invoiceParty(inv)).toBe(lose)
  })

  it('keeps the older row when both have one, filling only its empty terms from the newer', async () => {
    const [keep, lose] = [await account(), await account()]
    const older = await party(keep, NOV_30 - DAY, { termsDays: null, reference: 'Standing order' })
    const newer = await party(lose, NOV_30, { termsDays: 30, reference: 'PO 9', note: 'Pays on Fridays' })
    const ref = await merge(keep, lose)
    await run(unit => handler.merge(unit, ref))
    expect(await termsOf(keep)).toMatchObject({ termsDays: 30, standingReference: 'Standing order', note: 'Pays on Fridays' })
    expect([await partyOf(older), await partyOf(newer)]).toEqual([keep, lose])
    expect(await rows('SELECT action FROM core_account_merge_items WHERE merge_id = ? AND table_name = \'invoicing_parties\'', ref.mergeId)).toEqual([{ action: 'set-aside' }])
  })

  it('gives the survivor the merged-away row when that one is older, and swaps back on undo', async () => {
    const [keep, lose] = [await account(), await account()]
    const older = await party(lose, NOV_30 - DAY, { termsDays: 7 })
    const newer = await party(keep, NOV_30, { termsDays: 21, reference: 'PO 12' })
    const ref = await merge(keep, lose)
    await run(unit => handler.merge(unit, ref))
    expect(await termsOf(keep)).toMatchObject({ termsDays: 7, standingReference: 'PO 12' })
    expect([await partyOf(older), await partyOf(newer)]).toEqual([keep, lose])
    await run(unit => handler.merge(unit, ref))
    expect([await partyOf(older), await partyOf(newer)]).toEqual([keep, lose])

    await run(async unit => handler.undo!(unit, ref))
    expect([await partyOf(older), await partyOf(newer)]).toEqual([lose, keep])
  })
})
