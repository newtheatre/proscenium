// Stage two of a merge (part 4, Merge): the job core.merge-move re-points other modules' move
// columns after stage one has settled the person, runs their merge handlers first, waits on a
// handler that answers "not yet" without holding up other modules, and sets completed_at last.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NOT_YET, createUnit, inAccountScope, newId, recordMergeItems, useDb, type MergeHandler } from '#kit'
import { useRegistry } from '#kit/registry'
import { sessions } from '../../../../payments/server/db/schema'
import { Browser, deliver, env, grantDirectly, leaveIdentity, mailbox, reset, signInByEmail, staff, useIdentity } from './helpers'
import { inContext, rows, sent, setModule } from '../../../../../tests/integration/helpers'
import { restartStalledMerges } from '../../../server/identity/merge-move'
import { closeMerges } from '../../../server/identity/merge-undo'
import { reviewQueue } from '../../../server/identity/access-scheme'

// Front of house brings a real merge handler, so it is on here as it would be on any theatre whose
// rows it holds; a describe below switches it off.
beforeAll(async () => {
  await useIdentity()
  await setModule('front-of-house', true)
})
afterAll(async () => {
  await setModule('front-of-house', false)
  leaveIdentity()
})
beforeEach(reset)

async function tillSession(accountId: string): Promise<string> {
  const id = newId('till')
  const at = Date.now()
  await env.DB.prepare('INSERT INTO payments_sessions (id, point_label, opened_by, opened_at, state, float_minor, currency, created_at, updated_at) VALUES (?, \'Bar\', ?, ?, \'closed\', 0, \'GBP\', ?, ?)')
    .bind(id, accountId, at, at, at).run()
  return id
}

async function twoAccounts() {
  const admin = await staff()
  await grantDirectly(admin.accountId, ['core.account.merge'])
  const survivorId = await signInByEmail(new Browser())
  const mergedAccountId = await signInByEmail(new Browser())
  return { admin, survivorId, mergedAccountId }
}

const mergeOf = async (mergedAccountId: string) => (await rows<{ id: string, completed_at: number | null }>('SELECT id, completed_at FROM core_account_merges WHERE merged_account_id = ?', mergedAccountId))[0]!

describe('stage two of a merge', () => {
  it('completes when both accounts hold a row a person has once per account, such as a calendar feed address', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    for (const a of [survivorId, mergedAccountId])
      await env.DB.prepare('INSERT INTO calendar_feed_tokens (account_id, token_hash, generation, created_at) VALUES (?, ?, 1, 0)').bind(a, `hash-${a}`).run()
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    await deliver()
    expect((await mergeOf(mergedAccountId)).completed_at).not.toBeNull()
    expect(await rows('SELECT count(*) AS n FROM calendar_feed_tokens WHERE account_id IN (?, ?)', survivorId, mergedAccountId)).toEqual([{ n: 2 }])
  })

  it('moves another module\'s rows in the background; readers find them through the scope meanwhile', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    const till = await tillSession(mergedAccountId)
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)

    // Stage one left the payments row alone, and the merge is still moving.
    expect(await rows('SELECT opened_by FROM payments_sessions WHERE id = ?', till)).toEqual([{ opened_by: mergedAccountId }])
    const merge = await mergeOf(mergedAccountId)
    expect(merge.completed_at).toBeNull()
    // A read through the account scope already finds it under the survivor.
    const found = await inContext(async () => (await useDb().select({ id: sessions.id }).from(sessions).where(inAccountScope(sessions.openedBy, survivorId))).map(r => r.id))
    expect(found).toContain(till)

    await deliver()
    expect(await rows('SELECT opened_by FROM payments_sessions WHERE id = ?', till)).toEqual([{ opened_by: survivorId }])
    expect(await rows('SELECT action FROM core_account_merge_items WHERE merge_id = ? AND table_name = \'payments_sessions\'', merge.id)).toEqual([{ action: 'moved' }])
    expect((await mergeOf(mergedAccountId)).completed_at).not.toBeNull()
  })

  describe('with a module\'s merge handler', () => {
    const answers: (typeof NOT_YET | undefined)[] = []
    const calls: string[] = []
    const handler: MergeHandler = {
      merge(unit, merge) {
        calls.push(merge.mergeId)
        const answer = answers.shift()
        if (answer === NOT_YET) return NOT_YET
        recordMergeItems(unit, { mergeId: merge.mergeId, table: 'seats_ledger', column: 'buyer_id', mergedAccountId: merge.mergedAccountId, action: 'set-aside' })
      },
    }
    let restore: () => void = () => {}

    beforeEach(() => {
      const entry = useRegistry().modules.get('seats')!
      const contributes = entry.manifest.contributes as Record<string, unknown[]> | undefined
      const before = { contributes: contributes?.['core.merge-handler'], handlers: entry.handlers.contributions?.['core.merge-handler'] }
      ;(entry.manifest as any).contributes = { ...contributes, 'core.merge-handler': [{ id: 'seats.test', file: 'test' }] }
      ;(entry.handlers as any).contributions = { ...entry.handlers.contributions, 'core.merge-handler': { test: handler } }
      restore = () => {
        ;(entry.manifest as any).contributes = { ...entry.manifest.contributes, 'core.merge-handler': before.contributes }
        ;(entry.handlers as any).contributions = { ...entry.handlers.contributions, 'core.merge-handler': before.handlers }
        if (!before.contributes) delete (entry.manifest as any).contributes['core.merge-handler']
        if (!before.handlers) delete (entry.handlers as any).contributions['core.merge-handler']
      }
      answers.length = 0
      calls.length = 0
    })
    afterEach(() => restore())

    it('a handler that answers "not yet" makes its module wait while the others carry on', async () => {
      const { admin, survivorId, mergedAccountId } = await twoAccounts()
      const till = await tillSession(mergedAccountId)
      answers.push(NOT_YET)
      expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
      expect(await deliver()).toContain('deferred')

      // Payments moved regardless; the merge is not complete while seats waits.
      expect(await rows('SELECT opened_by FROM payments_sessions WHERE id = ?', till)).toEqual([{ opened_by: survivorId }])
      const merge = await mergeOf(mergedAccountId)
      expect(merge.completed_at).toBeNull()
      expect(await rows('SELECT deferrals, last_error FROM core_jobs WHERE name = \'core.merge-move\' AND state = \'queued\'')).toEqual([{ deferrals: 1, last_error: 'deferred: core.merge.not-yet:seats' }])

      // Later the handler is ready: seats finishes and the merge completes.
      const [waiting] = await rows<{ id: string }>('SELECT id FROM core_jobs WHERE name = \'core.merge-move\' AND state = \'queued\'')
      await env.DB.prepare('UPDATE core_jobs SET run_after = 0 WHERE id = ?').bind(waiting!.id).run()
      sent.push({ jobId: waiting!.id, lane: 'prompt' })
      await deliver()
      expect(calls).toHaveLength(2)
      expect((await mergeOf(mergedAccountId)).completed_at).not.toBeNull()
    })

    it('the hourly sweep starts a merge again whose job died, and a repeat does no harm', async () => {
      const { admin, survivorId, mergedAccountId } = await twoAccounts()
      const till = await tillSession(mergedAccountId)
      expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
      // The job is lost before it runs.
      await env.DB.prepare('UPDATE core_jobs SET state = \'dead\' WHERE name = \'core.merge-move\'').run()
      await deliver()
      expect((await mergeOf(mergedAccountId)).completed_at).toBeNull()

      await env.DB.prepare('UPDATE core_account_merges SET performed_at = performed_at - 7200000 WHERE merged_account_id = ?').bind(mergedAccountId).run()
      await inContext(async () => {
        const unit = createUnit()
        await restartStalledMerges(unit.view())
        await unit.commit()
      })
      await deliver()
      expect(await rows('SELECT opened_by FROM payments_sessions WHERE id = ?', till)).toEqual([{ opened_by: survivorId }])
      expect((await mergeOf(mergedAccountId)).completed_at).not.toBeNull()
      expect(calls).toHaveLength(1)
    })

    describe('while its module is switched off', () => {
      // seats_ledger.buyer_id stands in for a handler column here, and seats is switched off.
      let column: { meta: { account: { onMerge: string } } } | undefined
      beforeEach(async () => {
        const table = (useRegistry().tables as Map<string, any>).get('seats_ledger')
        column = Object.values(table.meta.columns as Record<string, any>).find(c => c.sql === 'buyer_id')
        column!.meta.account.onMerge = 'handler'
        await setModule('seats', false)
      })
      afterEach(async () => {
        column!.meta.account.onMerge = 'alias'
        await setModule('seats', true)
      })
      async function ledgerRow(buyerId: string) {
        const performanceId = newId('perf')
        await env.DB.prepare('INSERT INTO seats_performances (id, title, capacity, sold) VALUES (?, ?, 10, 0)').bind(performanceId, 'Hamlet').run()
        await env.DB.prepare('INSERT INTO seats_ledger (id, performance_id, quantity, buyer_id, created_at) VALUES (?, ?, 1, ?, ?)').bind(newId('led'), performanceId, buyerId, Date.now()).run()
      }

      it('does not wait for it when none of its handler columns names the merged-away account', async () => {
        const { admin, survivorId, mergedAccountId } = await twoAccounts()
        await ledgerRow(survivorId) // a row of someone else's is no reason to wait
        expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
        expect(await deliver()).not.toContain('deferred')
        expect(calls).toEqual([])
        expect((await mergeOf(mergedAccountId)).completed_at).not.toBeNull()
      })

      it('does not wait for a module with a handler but no handler columns, when nothing of it names the account', async () => {
        column!.meta.account.onMerge = 'alias'
        const { admin, survivorId, mergedAccountId } = await twoAccounts()
        expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
        expect(await deliver()).not.toContain('deferred')
        expect(calls).toEqual([])
        expect((await mergeOf(mergedAccountId)).completed_at).not.toBeNull()
      })

      it('waits for it while a handler column still names the merged-away account', async () => {
        const { admin, survivorId, mergedAccountId } = await twoAccounts()
        await ledgerRow(mergedAccountId)
        expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
        expect(await deliver()).toContain('deferred')
        expect(calls).toEqual([])
        expect((await mergeOf(mergedAccountId)).completed_at).toBeNull()
        expect(await rows('SELECT last_error FROM core_jobs WHERE name = \'core.merge-move\' AND state = \'queued\'')).toEqual([{ last_error: 'deferred: core.merge.module-off' }])
      })
    })
  })
})

describe('a merge on a theatre that never switched front of house on', () => {
  beforeEach(() => setModule('front-of-house', false))
  afterEach(() => setModule('front-of-house', true))

  it('completes without waiting for front of house when none of its rows names the account', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    expect(await deliver()).not.toContain('deferred')
    const merge = await mergeOf(mergedAccountId)
    expect(merge.completed_at).not.toBeNull()
    const listed = ((await admin.browser.get('/api/core/accounts/merges')).body.merges as { id: string }[]).find(m => m.id === merge.id)
    expect(listed).toEqual(expect.objectContaining({ state: 'complete', waitingOn: [] }))
  })

  it('waits for front of house while one of its move columns still names the account', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    const [dutyId, shiftId, at] = [newId('dty'), newId('shf'), Date.now()]
    await env.DB.batch([
      env.DB.prepare('INSERT INTO front_of_house_duties (id, name, call_before_minutes, stay_after_minutes, created_at, updated_at) VALUES (?, ?, 60, 30, ?, ?)').bind(dutyId, `Steward ${dutyId.slice(-6)}`, at, at),
      env.DB.prepare('INSERT INTO front_of_house_shifts (id, duty_id, title, places, call_at, ends_at, window_opens_at, window_closes_at, created_at, updated_at) VALUES (?, ?, \'Open day\', 1, ?, ?, ?, ?, ?, ?)').bind(shiftId, dutyId, at, at + 1, at, at + 1, at, at),
      env.DB.prepare('INSERT INTO front_of_house_assignments (id, shift_id, account_id, state, source, created_at, updated_at) VALUES (?, ?, ?, \'worked\', \'sign-up\', ?, ?)').bind(newId('asg'), shiftId, mergedAccountId, at, at),
    ])
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    expect(await deliver()).toContain('deferred')
    const merge = await mergeOf(mergedAccountId)
    expect(merge.completed_at).toBeNull()
    expect(await rows('SELECT json_extract(payload, \'$.module\') AS module, last_error FROM core_jobs WHERE name = \'core.merge-move\' AND state = \'queued\' AND json_extract(payload, \'$.mergeId\') = ?', merge.id))
      .toEqual([{ module: 'front-of-house', last_error: 'deferred: core.merge.module-off' }])
  })
})

describe('undoing a merge with two merge handlers', () => {
  const calls: string[] = []
  const handlerNamed = (name: string, notRestored = 0): MergeHandler => ({
    merge() {
      calls.push(`merge:${name}`)
    },
    undo() {
      calls.push(`undo:${name}`)
      return notRestored ? { notRestored, reason: `seats.merge.${name}-kept` } : undefined
    },
  })
  let restore: () => void = () => {}

  beforeEach(() => {
    const entry = useRegistry().modules.get('seats')!
    const before = { manifest: entry.manifest.contributes, handlers: entry.handlers.contributions }
    ;(entry.manifest as any).contributes = { ...before.manifest, 'core.merge-handler': [{ id: 'seats.first', file: 'first' }, { id: 'seats.second', file: 'second' }] }
    ;(entry.handlers as any).contributions = { ...before.handlers, 'core.merge-handler': { first: handlerNamed('first'), second: handlerNamed('second', 2) } }
    restore = () => {
      ;(entry.manifest as any).contributes = before.manifest
      ;(entry.handlers as any).contributions = before.handlers
    }
    calls.length = 0
  })
  afterEach(() => restore())

  it('runs the handlers\' undo in reverse order and records what one could not restore', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    await deliver()
    expect(calls).toEqual(['merge:first', 'merge:second'])
    const merge = await mergeOf(mergedAccountId)
    expect(merge.completed_at).not.toBeNull()
    const listedOf = async () => ((await admin.browser.get('/api/core/accounts/merges')).body.merges as { id: string }[]).find(m => m.id === merge.id)
    expect(await listedOf()).toEqual(expect.objectContaining({ state: 'complete', undoable: true, waitingOn: [], notRestored: [] }))

    expect((await admin.browser.post(`/api/core/accounts/merges/${merge.id}/undo`, {})).status).toBe(200)
    await deliver()
    expect(calls).toEqual(['merge:first', 'merge:second', 'undo:second', 'undo:first'])
    // The Merges screen says the merge is undone and what the module kept.
    expect(await listedOf()).toEqual(expect.objectContaining({ state: 'undone', undoable: false, notRestored: [{ handler: 'seats.second', count: 2, reason: 'seats.merge.second-kept' }] }))
    // Both people are told, at every address, that something could not be put back.
    const told = mailbox.filter(m => m.subject === 'Your accounts at The Test Theatre have been separated again')
    expect(told.length).toBeGreaterThan(0)
    const addresses = (await rows<{ address: string }>('SELECT address FROM core_account_emails WHERE account_id IN (?, ?) AND verified_at IS NOT NULL', survivorId, mergedAccountId)).map(r => r.address).sort()
    expect(told.map(m => m.address).sort()).toEqual(addresses)
    const notes = await rows<{ detail: string }>('SELECT detail FROM core_audit WHERE record_id = ? AND detail LIKE \'%not-restored%\'', survivorId)
    expect(notes.map(n => JSON.parse(n.detail))).toEqual([{ mergeId: merge.id, undo: 'not-restored', handler: 'seats.second', notRestored: 2, reason: 'seats.merge.second-kept' }])
    expect(await rows('SELECT merged_into_id FROM core_accounts WHERE id = ?', mergedAccountId)).toEqual([{ merged_into_id: null }])
  })
})

describe('undoing a merge, and closing it', () => {
  it('waits until the merge is complete, then puts every listed row back and parts the accounts', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    const till = await tillSession(mergedAccountId)
    const [email] = await rows<{ id: string }>('SELECT id FROM core_account_emails WHERE account_id = ?', mergedAccountId)
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    const merge = await mergeOf(mergedAccountId)
    expect((await admin.browser.post(`/api/core/accounts/merges/${merge.id}/undo`, {})).body.code).toBe('core.merge.still-moving')

    await deliver()
    expect((await admin.browser.post(`/api/core/accounts/merges/${merge.id}/undo`, {})).status).toBe(200)
    // The alias stands until the job's last unit.
    expect(await rows('SELECT merged_into_id FROM core_accounts WHERE id = ?', mergedAccountId)).toEqual([{ merged_into_id: survivorId }])
    expect((await admin.browser.post(`/api/core/accounts/merges/${merge.id}/undo`, {})).body.code).toBe('core.merge.undoing')

    await deliver()
    expect(await rows('SELECT opened_by FROM payments_sessions WHERE id = ?', till)).toEqual([{ opened_by: mergedAccountId }])
    expect(await rows('SELECT account_id FROM core_account_emails WHERE id = ?', email!.id)).toEqual([{ account_id: mergedAccountId }])
    expect(await rows('SELECT merged_into_id FROM core_accounts WHERE id = ?', mergedAccountId)).toEqual([{ merged_into_id: null }])
    expect(await rows<{ undone_at: number | null }>('SELECT undone_at FROM core_account_merges WHERE id = ?', merge.id)).toEqual([{ undone_at: expect.any(Number) }])
  })

  it('gives back, as a new grant, a grant the merge ended as a duplicate', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    const { roleId } = await grantDirectly(survivorId, ['core.role.read'])
    const { grantId } = await grantDirectly(mergedAccountId, [], { roleId })
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    expect(await rows('SELECT ended_reason FROM core_grant_ends WHERE grant_id = ?', grantId)).toEqual([{ ended_reason: 'replaced' }])
    await deliver()
    const merge = await mergeOf(mergedAccountId)
    expect((await admin.browser.post(`/api/core/accounts/merges/${merge.id}/undo`, {})).status).toBe(200)
    await deliver()
    expect(await rows('SELECT account_id FROM core_grants g WHERE role_id = ? AND NOT EXISTS (SELECT 1 FROM core_grant_ends e WHERE e.grant_id = g.id) ORDER BY account_id', roleId))
      .toEqual([survivorId, mergedAccountId].sort().map(account_id => ({ account_id })))
  })

  it('closes a complete merge once its window has passed: items go, the old account keeps only its alias', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    await env.DB.prepare('UPDATE core_accounts SET name = \'Old Name\' WHERE id = ?').bind(mergedAccountId).run()
    await tillSession(mergedAccountId)
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    await deliver()
    const merge = await mergeOf(mergedAccountId)
    await env.DB.prepare('UPDATE core_account_merges SET undo_until = 1 WHERE id = ?').bind(merge.id).run()
    await inContext(async () => {
      const unit = createUnit()
      await closeMerges(unit.view())
      await unit.commit()
    })
    expect(await rows('SELECT count(*) AS n FROM core_account_merge_items WHERE merge_id = ?', merge.id)).toEqual([{ n: 0 }])
    expect(await rows('SELECT name, merged_into_id FROM core_accounts WHERE id = ?', mergedAccountId)).toEqual([{ name: null, merged_into_id: survivorId }])
    expect((await admin.browser.post(`/api/core/accounts/merges/${merge.id}/undo`, {})).body.code).toBe('core.merge.cannot-undo')
  })
})

describe('an access application, notification choices and sign-in on a merge', () => {
  async function profile(accountId: string, status: 'submitted' | 'accepted' | 'rejected') {
    await env.DB.prepare('INSERT INTO core_access_profiles (account_id, status, payload, pending, submitted_at, submitted_via, decided_at, updated_at) VALUES (?, ?, ?, ?, 1, \'self\', ?, 1)')
      .bind(accountId, status, status === 'accepted' ? '{}' : null, status === 'submitted' ? '{}' : null, status === 'submitted' ? null : 1).run()
  }
  async function choice(accountId: string, topic: string, enabled: boolean) {
    await env.DB.prepare('INSERT INTO core_notification_preferences (account_id, topic_key, channel, side, enabled, digest) VALUES (?, ?, \'email\', \'audience\', ?, \'immediate\')')
      .bind(accountId, topic, enabled ? 1 : 0).run()
  }
  const statusOf = async (accountId: string) => (await rows<{ status: string }>('SELECT status FROM core_access_profiles WHERE account_id = ?', accountId))[0]?.status ?? null
  const choicesOf = async (accountId: string) => rows('SELECT topic_key, enabled FROM core_notification_preferences WHERE account_id = ? ORDER BY topic_key', accountId)
  async function merged(admin: Awaited<ReturnType<typeof twoAccounts>>['admin'], survivorId: string, mergedAccountId: string) {
    expect((await admin.browser.post('/api/core/accounts/merge', { survivorId, mergedAccountId })).status).toBe(200)
    await deliver()
    return mergeOf(mergedAccountId)
  }
  async function undone(admin: Awaited<ReturnType<typeof twoAccounts>>['admin'], mergeId: string) {
    expect((await admin.browser.post(`/api/core/accounts/merges/${mergeId}/undo`, {})).status).toBe(200)
    await deliver()
  }
  async function closed(mergeId: string) {
    await env.DB.prepare('UPDATE core_account_merges SET undo_until = 1 WHERE id = ?').bind(mergeId).run()
    await inContext(async () => {
      const unit = createUnit()
      await closeMerges(unit.view())
      await unit.commit()
    })
  }

  it('keeps the application further along, sets the other aside, and an undo gives each back', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    await profile(survivorId, 'rejected')
    await profile(mergedAccountId, 'accepted')
    const merge = await merged(admin, survivorId, mergedAccountId)
    expect(await statusOf(survivorId)).toBe('accepted')
    expect(await statusOf(mergedAccountId)).toBe('rejected')

    await undone(admin, merge.id)
    expect(await statusOf(survivorId)).toBe('rejected')
    expect(await statusOf(mergedAccountId)).toBe('accepted')
  })

  it('leaves a set-aside application out of the reviewers\' queue, and deletes it when the window closes', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    await profile(survivorId, 'accepted')
    await profile(mergedAccountId, 'submitted')
    const merge = await merged(admin, survivorId, mergedAccountId)
    expect(await statusOf(survivorId)).toBe('accepted')
    expect(await statusOf(mergedAccountId)).toBe('submitted')
    expect(await inContext(() => reviewQueue())).toEqual([])

    await closed(merge.id)
    expect(await rows('SELECT account_id FROM core_access_profiles WHERE account_id IN (?, ?)', survivorId, mergedAccountId)).toEqual([{ account_id: survivorId }])
  })

  it('lets an opt-out win, and an undo gives each its own choices while the opt-out stays on both', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    await choice(survivorId, 'shows', true)
    await choice(mergedAccountId, 'shows', false)
    await choice(mergedAccountId, 'offers', false)
    await choice(mergedAccountId, 'news', true)
    const merge = await merged(admin, survivorId, mergedAccountId)
    expect(await choicesOf(survivorId)).toEqual([{ topic_key: 'news', enabled: 1 }, { topic_key: 'offers', enabled: 0 }, { topic_key: 'shows', enabled: 0 }])

    await undone(admin, merge.id)
    expect(await choicesOf(mergedAccountId)).toEqual([{ topic_key: 'news', enabled: 1 }, { topic_key: 'offers', enabled: 0 }, { topic_key: 'shows', enabled: 0 }])
    expect(await choicesOf(survivorId)).toEqual([{ topic_key: 'offers', enabled: 0 }, { topic_key: 'shows', enabled: 0 }])
  })

  it('keeps the survivor\'s pins, gives it the other account\'s it lacks, and a pin both hold stays once (UI-49)', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    const pin = (accountId: string, entry: string, position: number) => env.DB.prepare('INSERT INTO core_navigation_pins (account_id, entry_id, position) VALUES (?, ?, ?)').bind(accountId, entry, position).run()
    const pinsOf = (accountId: string) => rows('SELECT entry_id, position FROM core_navigation_pins WHERE account_id = ? ORDER BY position, entry_id', accountId)
    await pin(survivorId, 'core.productions', 0)
    await pin(survivorId, 'core.people', 1)
    await pin(mergedAccountId, 'core.people', 0)
    await pin(mergedAccountId, 'box-office.orders', 1)
    const merge = await merged(admin, survivorId, mergedAccountId)
    expect(await pinsOf(survivorId)).toEqual([{ entry_id: 'core.productions', position: 0 }, { entry_id: 'box-office.orders', position: 1 }, { entry_id: 'core.people', position: 1 }])
    // The pin both held is set aside on the merged account, not duplicated on the survivor.
    expect(await pinsOf(mergedAccountId)).toEqual([{ entry_id: 'core.people', position: 0 }])

    await undone(admin, merge.id)
    expect(await pinsOf(survivorId)).toEqual([{ entry_id: 'core.productions', position: 0 }, { entry_id: 'core.people', position: 1 }])
    expect(await pinsOf(mergedAccountId)).toEqual([{ entry_id: 'core.people', position: 0 }, { entry_id: 'box-office.orders', position: 1 }])
  })

  it('keeps the survivor\'s authenticator and sharing choice, and an undo gives the other account its own', async () => {
    const { admin, survivorId, mergedAccountId } = await twoAccounts()
    for (const a of [survivorId, mergedAccountId]) {
      await env.DB.prepare('INSERT INTO core_authenticators (id, account_id, secret_sealed, last_step, confirmed_at, created_at) VALUES (?, ?, \'x\', 0, 1, 1)').bind(newId('aut'), a).run()
      await env.DB.prepare('INSERT INTO core_access_shares (account_id, purpose, created_at) VALUES (?, \'box-office.on-the-night\', 1)').bind(a).run()
    }
    const [own] = await rows<{ id: string }>('SELECT id FROM core_authenticators WHERE account_id = ?', survivorId)
    const merge = await merged(admin, survivorId, mergedAccountId)
    expect(await rows('SELECT id FROM core_authenticators WHERE account_id = ?', survivorId)).toEqual([own])

    await undone(admin, merge.id)
    expect(await rows('SELECT count(*) AS n FROM core_authenticators WHERE account_id = ?', mergedAccountId)).toEqual([{ n: 1 }])
    expect(await rows('SELECT count(*) AS n FROM core_access_shares WHERE account_id = ?', mergedAccountId)).toEqual([{ n: 1 }])
  })
})
