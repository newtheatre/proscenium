// T-AV-29 (AV-22): two accounts on one request, poll and meeting. The merge keeps the further-along
// row of each and sets the other aside; reads and answers see one person; undo brings both back.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type Actor, type MergeRef, type UnitView } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { settleMerge } from '../../server/merge'
import { answer, sentRequests } from '../../server/requests'
import { pollView, sentPolls, vote } from '../../server/polls'
import { myMeetings } from '../../server/meetings'

const NOV_24 = Date.UTC(2026, 10, 24, 9)
const HOUR = 3_600_000
const DAY = 24 * HOUR

const run = <T>(fn: (unit: UnitView) => Promise<T> | T) => inContext(async () => {
  const unit = createUnit()
  const out = await fn(unit.view())
  await unit.commit()
  return out
})
const read = <T>(fn: () => Promise<T>) => inContext(fn)
const actor = (accountId: string) => ({ accountId }) as Actor

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', ?)', id, name, NOV_24)
  return id
}

/** One request, one poll with one slot and one meeting, each with both accounts on it. */
async function both(organiser: string, survivor: string, merged: string) {
  const request = newId('avrq')
  await rows('INSERT INTO availability_requests (id, title, from_date, to_date, due_on, opened_by, created_at, updated_at) VALUES (?, \'Spring term\', \'2026-12-01\', \'2026-12-20\', \'2026-11-30\', ?, ?, ?)', request, organiser, NOV_24, NOV_24)
  await rows('INSERT INTO availability_request_people (id, request_id, account_id, state, created_at, updated_at) VALUES (?, ?, ?, \'asked\', ?, ?)', newId('avrp'), request, survivor, NOV_24, NOV_24)
  await rows('INSERT INTO availability_request_people (id, request_id, account_id, state, answered_at, created_at, updated_at) VALUES (?, ?, ?, \'answered\', ?, ?, ?)', newId('avrp'), request, merged, NOV_24, NOV_24, NOV_24)
  const find = newId('avfd')
  const slot = newId('avfs')
  await rows('INSERT INTO availability_finds (id, title, length_minutes, answers_by, created_by, created_at, updated_at) VALUES (?, \'Read-through\', 120, ?, ?, ?, ?)', find, NOV_24 + 3 * DAY, organiser, NOV_24, NOV_24)
  await rows('INSERT INTO availability_find_slots (id, find_id, starts_at, ends_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', slot, find, NOV_24 + 7 * DAY, NOV_24 + 7 * DAY + 2 * HOUR, NOV_24, NOV_24)
  await rows('INSERT INTO availability_find_people (find_id, account_id, must_have, created_at, updated_at) VALUES (?, ?, 0, ?, ?), (?, ?, 1, ?, ?)', find, survivor, NOV_24, NOV_24, find, merged, NOV_24, NOV_24)
  await rows('INSERT INTO availability_find_votes (id, slot_id, account_id, answer, created_at, updated_at) VALUES (?, ?, ?, \'no\', ?, ?), (?, ?, ?, \'yes\', ?, ?)', newId('avfv'), slot, survivor, NOV_24, NOV_24, newId('avfv'), slot, merged, NOV_24, NOV_24 + HOUR)
  const meeting = newId('avmt')
  await rows('INSERT INTO availability_meetings (id, title, starts_at, ends_at, arranged_by, created_at, updated_at) VALUES (?, \'Production meeting\', ?, ?, ?, ?, ?)', meeting, NOV_24 + 2 * DAY, NOV_24 + 2 * DAY + HOUR, organiser, NOV_24, NOV_24)
  await rows('INSERT INTO availability_meeting_invitees (id, meeting_id, account_id, response, responded_at, created_at, updated_at) VALUES (?, ?, ?, \'going\', ?, ?, ?)', newId('avmi'), meeting, survivor, NOV_24, NOV_24, NOV_24)
  await rows('INSERT INTO availability_meeting_invitees (id, meeting_id, account_id, response, created_at, updated_at) VALUES (?, ?, ?, \'pending\', ?, ?)', newId('avmi'), meeting, merged, NOV_24, NOV_24)
  return { request, find, slot, meeting }
}

async function merge(survivorId: string, mergedAccountId: string): Promise<MergeRef> {
  const id = newId('mrg')
  await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivorId, mergedAccountId)
  await rows('INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, \'staff\', ?, ?, ?)', id, survivorId, mergedAccountId, survivorId, NOV_24, NOV_24 + 30 * DAY)
  return { mergeId: id, survivorId, mergedAccountId }
}

beforeAll(async () => {
  await setModule('availability', true)
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
})
afterEach(() => setClock(undefined))

describe('merge and undo (T-AV-29)', () => {
  it('keeps the further-along row of each, reads one person, answers the row kept, and undo restores both', async () => {
    setClock(NOV_24 + HOUR)
    const [organiser, survivor, merged] = [await account('Olu Organiser'), await account('Sam Kept'), await account('Sam Old')]
    const { request, find, slot } = await both(organiser, survivor, merged)
    const ref = await merge(survivor, merged)

    await run(unit => settleMerge(unit, ref))
    await run(unit => settleMerge(unit, ref))
    const items = await rows<{ table_name: string, account_id: string }>(`SELECT i.table_name, coalesce(p.account_id, f.account_id, v.account_id, m.account_id) AS account_id FROM core_account_merge_items i
      LEFT JOIN availability_request_people p ON i.table_name = 'availability_request_people' AND p.rowid = CAST(i.row_id AS INTEGER)
      LEFT JOIN availability_find_people f ON i.table_name = 'availability_find_people' AND f.rowid = CAST(i.row_id AS INTEGER)
      LEFT JOIN availability_find_votes v ON i.table_name = 'availability_find_votes' AND v.rowid = CAST(i.row_id AS INTEGER)
      LEFT JOIN availability_meeting_invitees m ON i.table_name = 'availability_meeting_invitees' AND m.rowid = CAST(i.row_id AS INTEGER)
      WHERE i.merge_id = ? AND i.action = 'set-aside' ORDER BY i.table_name`, ref.mergeId)
    expect(items).toEqual([
      { table_name: 'availability_find_people', account_id: survivor },
      { table_name: 'availability_find_votes', account_id: survivor },
      { table_name: 'availability_meeting_invitees', account_id: merged },
      { table_name: 'availability_request_people', account_id: survivor },
    ])

    expect((await read(() => sentRequests(organiser)))[0]!.counts).toEqual({ asked: 0, answered: 1, lapsed: 0, withdrawn: 0 })
    expect(await read(() => myMeetings(survivor))).toMatchObject([{ response: 'going', going: 1, invited: 1 }])
    expect((await read(() => sentPolls(actor(organiser))))[0]).toMatchObject({ asked: 1, answered: 1 })
    const poll = await read(() => pollView(find, actor(organiser)))
    expect(poll.people).toEqual([{ accountId: survivor, name: 'Sam Kept', must: true, answers: { [slot]: 'yes' } }])
    expect(poll.tallies![slot]).toEqual({ 'yes': 1, 'if-need-be': 0, 'no': 0 })

    await run(unit => answer(unit, request, survivor))
    await run(unit => vote(unit, find, actor(survivor), [{ slotId: slot, answer: 'if-need-be' }]))
    expect(await rows('SELECT account_id, answer FROM availability_find_votes WHERE slot_id = ? ORDER BY answer', slot))
      .toEqual([{ account_id: merged, answer: 'if-need-be' }, { account_id: survivor, answer: 'no' }])

    await rows('UPDATE core_account_merges SET undone_at = ? WHERE id = ?', NOV_24 + 2 * HOUR, ref.mergeId)
    await rows('UPDATE core_accounts SET merged_into_id = NULL WHERE id = ?', merged)
    expect((await read(() => sentRequests(organiser)))[0]!.counts).toEqual({ asked: 1, answered: 1, lapsed: 0, withdrawn: 0 })
    expect(await read(() => myMeetings(merged))).toMatchObject([{ response: 'pending', going: 1, invited: 2 }])
    expect((await read(() => sentPolls(actor(organiser))))[0]).toMatchObject({ asked: 2, answered: 2 })
  })
})
