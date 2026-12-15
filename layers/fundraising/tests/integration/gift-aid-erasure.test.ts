// Gift Aid and erasure (E2): an erased donor's declarations end; one that covered a claimed gift is
// kept until the retention has passed after that gift's accounting year, the rest anonymised at once.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { currentPolicyVersion } from '#modules/core'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import { eraseAccount } from '../../../core/server/identity/erasure'
import defaultFund from '../../server/listeners/default-fund'
import sweepTask from '../../server/tasks/sweep-retention'

const NOV_24 = Date.UTC(2026, 10, 24, 12) // not-policy: a test's moment
const noon = (day: string) => Date.parse(`${day}T12:00:00Z`)

async function commit(write: (unit: ReturnType<ReturnType<typeof createUnit>['view']>) => unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await write(unit.view())
    await unit.commit()
  })
}

let fund = ''
let wording = ''
let reference = 5000 // not-policy: a test's first gift reference

async function account(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)').bind(id, name, NOV_24, NOV_24).run()
  return id
}

async function declaration(accountId: string, lastName: string): Promise<string> {
  const id = newId('gdc')
  await env.DB.prepare("INSERT INTO fundraising_declarations (id, account_id, contact_email, title, first_name, last_name, house, postcode, kind, covers_from, made_on, method, wording_version_id, created_at) VALUES (?, ?, ?, 'Dr', 'Ada', ?, '12', 'NG7 2RD', 'enduring', '2022-04-06', '2022-04-06', 'online', ?, ?)")
    .bind(id, accountId, `${lastName.toLowerCase()}@example.org`, lastName, wording, NOV_24).run()
  return id
}

async function gift(declarationId: string, receivedOn: string, giftAid: 'eligible' | 'claimed'): Promise<string> {
  const id = newId('gdn')
  reference += 1
  await env.DB.prepare("INSERT INTO fundraising_donations (id, reference, amount_minor, currency, fund_id, channel, state, received_on, gift_aid, declaration_id, created_at, updated_at) VALUES (?, ?, 5000, 'GBP', ?, 'online', 'received', ?, ?, ?, ?, ?)")
    .bind(id, `G-${reference}`, fund, receivedOn, giftAid, declarationId, NOV_24, NOV_24).run()
  return id
}

// FR-24: a paper form's scan, kept with its declaration and gone when the declaration is anonymised.
async function scan(declarationId: string): Promise<string> {
  const id = newId('fil')
  await env.DB.prepare("INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, text_class, media_type, byte_size, sha256, access, state, attached_at, created_at) VALUES (?, ?, 'fundraising.declaration', ?, 'fundraising.declaration-scan', 'personal', 'application/pdf', 10, 'x', 'record', 'ready', ?, ?)")
    .bind(id, `files/${id}`, declarationId, NOV_24, NOV_24).run()
  return id
}
const scanState = async (id: string) => (await rows<{ state: string }>('SELECT state FROM core_files WHERE id = ?', id))[0]!.state

const declarationOf = async (id: string) => (await rows<{ first_name: string | null, last_name: string | null, postcode: string | null, contact_email: string | null }>(
  'SELECT first_name, last_name, postcode, contact_email FROM fundraising_declarations WHERE id = ?', id))[0]!
const giftOf = async (id: string) => (await rows<{ gift_aid: string, gift_aid_reason: string | null, declaration_id: string | null }>(
  'SELECT gift_aid, gift_aid_reason, declaration_id FROM fundraising_donations WHERE id = ?', id))[0]!
const kept = async () => (await rows<{ declaration_id: string }>('SELECT declaration_id FROM fundraising_declaration_erasures')).map(r => r.declaration_id)

let claimed = ''
let unclaimed = ''
let other = ''
let stillEligible = ''
let lapsed = ''
let claimedScan = ''
let unclaimedScan = ''

beforeAll(async () => {
  setClock(NOV_24)
  await commit(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { confirm: true }))
  for (const id of ['finance', 'payments', 'fundraising']) await setModule(id, true)
  await commit(unit => defaultFund({ payload: { moduleId: 'fundraising' } } as never, unit))
  fund = (await rows<{ id: string }>('SELECT id FROM fundraising_funds WHERE is_default = 1'))[0]!.id
  await commit(async (unit) => {
    await changeSetting(unit, 'fundraising.gift-aid.charity-name', 'New Theatre Trust', { confirm: true })
    await changeSetting(unit, 'fundraising.gift-aid.hmrc-reference', 'AB12345', { confirm: true })
  })
  await commit(unit => changeSetting(unit, 'fundraising.gift-aid.enabled', true, { confirm: true }))
  wording = (await inContext(() => currentPolicyVersion('gift-aid')))!.id
  const ada = await account('Ada Lovelace')
  claimed = await declaration(ada, 'Lovelace')
  await gift(claimed, '2022-09-01', 'claimed')
  stillEligible = await gift(claimed, '2026-10-01', 'eligible')
  unclaimed = await declaration(ada, 'Byron')
  lapsed = await gift(unclaimed, '2026-10-02', 'eligible')
  other = await declaration(await account('Grace Hopper'), 'Hopper')
  claimedScan = await scan(claimed)
  unclaimedScan = await scan(unclaimed)
  await inContext(() => eraseAccount(ada))
})

describe('erasing a donor with Gift Aid declarations (E2)', () => {
  it('anonymises a declaration no claim has taken, and its gifts can no longer be claimed', async () => {
    expect(await declarationOf(unclaimed)).toEqual({ first_name: null, last_name: null, postcode: null, contact_email: null })
    expect(await giftOf(lapsed)).toEqual({ gift_aid: 'ineligible', gift_aid_reason: 'no-declaration', declaration_id: null })
    expect(await scanState(unclaimedScan)).toBe('deleted')
  })

  it('keeps a declaration that covered a claimed gift, ended so it covers nothing new', async () => {
    expect(await declarationOf(claimed)).toMatchObject({ first_name: 'Ada', last_name: 'Lovelace', postcode: 'NG7 2RD' })
    expect(await giftOf(stillEligible)).toMatchObject({ gift_aid: 'eligible', declaration_id: claimed })
    expect(await kept()).toEqual([claimed])
    expect(await scanState(claimedScan)).toBe('ready')
    const ends = await rows<{ declaration_id: string, ends_on: string, reason: string }>('SELECT declaration_id, ends_on, reason FROM fundraising_declaration_ends ORDER BY ends_on')
    expect(ends.map(e => [e.declaration_id, e.ends_on, e.reason]).sort()).toEqual([[claimed, '2026-11-24', 'donor-cancelled'], [unclaimed, '2026-11-24', 'donor-cancelled']].sort())
  })

  it('leaves everyone else alone', async () => {
    expect(await declarationOf(other)).toMatchObject({ last_name: 'Hopper', postcode: 'NG7 2RD' })
  })
})

describe('the retention sweep (E2)', () => {
  it('anonymises a kept declaration once the retention has passed after the last claimed gift\'s year', async () => {
    // Ruling 13: a donor never erased, with declarations ended long ago, is swept by the same rule.
    const grace = await account('Grace Turing')
    const ended = async (lastName: string) => {
      const id = await declaration(grace, lastName)
      await env.DB.prepare("INSERT INTO fundraising_declaration_ends (declaration_id, ends_on, reason, created_at) VALUES (?, '2023-01-01', 'donor-cancelled', ?)").bind(id, NOV_24).run()
      return id
    }
    const endedClaimed = await ended('Turing')
    await gift(endedClaimed, '2022-09-01', 'claimed')
    const endedNone = await ended('Noether')
    const endedEligible = await ended('Curie')
    await gift(endedEligible, '2022-09-01', 'claimed')
    await gift(endedEligible, '2022-12-01', 'eligible')
    // A gift on 1 September 2022 is in the year to 31 July 2023; six years (2190 days) after is 29 July 2029.
    setClock(noon('2029-07-29'))
    await commit(unit => sweepTask(unit))
    expect((await declarationOf(claimed)).last_name).toBe('Lovelace')
    expect((await declarationOf(endedClaimed)).last_name).toBe('Turing')
    expect((await declarationOf(endedNone)).last_name).toBeNull() // six years after it ended, on 1 January 2023
    setClock(noon('2029-07-30'))
    await commit(unit => sweepTask(unit))
    expect(await declarationOf(claimed)).toEqual({ first_name: null, last_name: null, postcode: null, contact_email: null })
    expect(await declarationOf(endedClaimed)).toEqual({ first_name: null, last_name: null, postcode: null, contact_email: null })
    expect((await declarationOf(endedEligible)).last_name).toBe('Curie') // a gift on it may still be claimed
    expect(await kept()).toEqual([])
    expect(await scanState(claimedScan)).toBe('deleted')
    expect((await declarationOf(other)).last_name).toBe('Hopper')
  })
})
