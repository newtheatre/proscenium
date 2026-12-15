// T-AV-28 (AV-22): erasing someone deletes every personal row of theirs in one go; an invitation to a
// meeting still to come goes, one to a past meeting stays as the tombstone, so its counts stay true.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, setClock } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { eraseAccount } from '../../../core/server/identity/erasure'

const NOV_24 = Date.UTC(2026, 10, 24, 9)
const HOUR = 3_600_000

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, \'self\', ?)', id, name, NOV_24)
  return id
}
async function meeting(organiser: string, startsAt: number, invitees: string[]): Promise<string> {
  const id = newId('avmt')
  await rows('INSERT INTO availability_meetings (id, title, starts_at, ends_at, arranged_by, created_at, updated_at) VALUES (?, \'Production meeting\', ?, ?, ?, ?, ?)', id, startsAt, startsAt + HOUR, organiser, NOV_24, NOV_24)
  for (const a of invitees) await rows('INSERT INTO availability_meeting_invitees (id, meeting_id, account_id, response, created_at, updated_at) VALUES (?, ?, ?, \'going\', ?, ?)', newId('avmi'), id, a, NOV_24, NOV_24)
  return id
}
const count = async (sql: string, ...params: unknown[]) => ((await rows<{ n: number }>(sql, ...params))[0]!).n

beforeAll(async () => {
  await setModule('availability', true)
})

describe('erasure (T-AV-28)', () => {
  it('deletes the person\'s rows, their invitations still to come, and keeps past invitations as the tombstone', async () => {
    setClock(NOV_24)
    const [ann, ben, organiser] = [await account('Ann Erased'), await account('Ben Kept'), await account('Olu Organiser')]
    await rows('INSERT INTO availability_profiles (account_id, changed_at, created_at, updated_at) VALUES (?, ?, ?, ?)', ann, NOV_24, NOV_24, NOV_24)
    const pattern = newId('avpt')
    await rows('INSERT INTO availability_patterns (id, account_id, label, starts_on, created_at, updated_at) VALUES (?, ?, \'Term\', \'2026-09-01\', ?, ?)', pattern, ann, NOV_24, NOV_24)
    await rows('INSERT INTO availability_pattern_lines (id, pattern_id, weekday, from_local, until_local, level, created_at, updated_at) VALUES (?, ?, 2, \'18:00\', \'22:00\', \'busy\', ?, ?)', newId('avpl'), pattern, NOV_24, NOV_24)
    await rows('INSERT INTO availability_exceptions (id, account_id, first_date, last_date, level, reason, entered_by, created_at, updated_at) VALUES (?, ?, \'2026-12-01\', \'2026-12-02\', \'busy\', \'A wedding\', ?, ?, ?)', newId('avex'), ann, ann, NOV_24, NOV_24)
    const past = await meeting(organiser, NOV_24 - 48 * HOUR, [ann, ben])
    const coming = await meeting(organiser, NOV_24 + 48 * HOUR, [ann, ben])

    await inContext(async () => eraseAccount(ann))
    for (const table of ['availability_profiles', 'availability_patterns', 'availability_exceptions']) expect(await count(`SELECT count(*) AS n FROM ${table} WHERE account_id = ?`, ann)).toBe(0)
    expect(await count('SELECT count(*) AS n FROM availability_pattern_lines WHERE pattern_id = ?', pattern)).toBe(0)
    expect(await count('SELECT count(*) AS n FROM availability_meeting_invitees WHERE meeting_id = ?', coming)).toBe(1)
    expect(await count('SELECT count(*) AS n FROM availability_meeting_invitees WHERE meeting_id = ? AND response = \'going\'', past)).toBe(2)
    expect(await rows('SELECT name FROM core_accounts WHERE id = ?', ann)).not.toEqual([{ name: 'Ann Erased' }])
  })
})
