// Reminders, production dates and more time (INV-24 to INV-26, INV-27's erasure; R1, R3 to R5, L9,
// L10, I-17): borrowers reminded once and chased while late, hired-in kit, messages after each
// decision, loans following their production, asking for and giving more time, and retention.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId, setAccessProvider, setClock, type UnitView } from '#kit'
import { call, deliver, env, inContext, person, rows, server, testAccess } from '../../../../tests/integration/helpers'
import createVenue from '../../../core/server/api/core/venues/index.post'
import requestRoute from '../../server/api/inventory/requests/index.post'
import approve from '../../server/api/inventory/loans/[id]/approve.post'
import cancel from '../../server/api/inventory/loans/[id]/cancel.post'
import dueBack from '../../server/api/inventory/loans/[id]/due-back.post'
import askRoute from '../../server/api/inventory/loans/[id]/more-time.post'
import refuseRoute from '../../server/api/inventory/loans/[id]/more-time.delete'
import { remindLoans } from '../../server/reminders'
import { followProduction, productionCancelled } from '../../server/redating'
import { sweepRetention } from '../../server/retention'
import { at, DAY, day, item, JAN_12, ready, shelf, type Shelf } from './stage'

const app = server({
  'POST /api/core/venues': createVenue,
  'POST /api/inventory/requests': requestRoute,
  'POST /api/inventory/loans/:id/approve': approve,
  'POST /api/inventory/loans/:id/cancel': cancel,
  'POST /api/inventory/loans/:id/due-back': dueBack,
  'POST /api/inventory/loans/:id/more-time': askRoute,
  'DELETE /api/inventory/loans/:id/more-time': refuseRoute,
})

// holdersOf asks the access provider for each candidate's grants: these accounts hold what is mapped.
const holding = new Map<string, string>()
const lead = person(['inventory.loan.approve'])
let venueId = ''
let spaceId = ''

async function req<T = any>(method: string, path: string, body: unknown, actor: object = lead): Promise<{ status: number, body: T }> {
  const response = await call(app, method, path, { actor: actor as any, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
const code = (r: { body: any }) => r.body?.code ?? r.body?.data?.code
const detailOf = (r: { body: any }) => r.body?.detail ?? r.body?.data?.detail
const ok = (r: { status: number, body: any }) => {
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
const run = (fn: (unit: UnitView) => Promise<unknown>) => inContext(async () => {
  const unit = createUnit()
  await fn(unit.view())
  await unit.commit()
})
const told = async (type: string, who: { accountId?: string, address?: string }) =>
  (await rows<{ n: number }>('SELECT count(*) AS n FROM core_notifications WHERE type_key = ? AND (account_id = ? OR address = ?)', type, who.accountId ?? '', who.address ?? ''))[0]!.n
const payload = async (type: string, accountId: string) =>
  JSON.parse((await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE type_key = ? AND account_id = ? ORDER BY rowid DESC', type, accountId))[0]!.payload) as Record<string, string>

/** A real account whose grants hold `ability` everywhere, so holdersOf finds it. */
async function holder(ability: string): Promise<string> {
  const accountId = newId('acc')
  const roleId = newId('rol')
  const now = Date.now()
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Kit Keeper\', \'self\', ?, ?)').bind(accountId, now, now).run()
  await env.DB.prepare('INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, \'Kit\', 0, 1, 0, \'none\', ?)').bind(roleId, `kit-${roleId.slice(-8)}`, now).run()
  await env.DB.prepare('INSERT INTO core_role_abilities (role_id, ability) VALUES (?, ?)').bind(roleId, ability).run()
  await env.DB.prepare('INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, \'site\', ?, \'acc_testgranter\', ?)').bind(newId('gra'), accountId, roleId, now - 1000, now - 1000).run()
  holding.set(accountId, ability)
  return accountId
}

/** A real member account, so a message to them is written. */
async function borrower(): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, \'Bea Borrower\', \'self\', ?, ?)').bind(id, Date.now(), Date.now()).run()
  return id
}

/** An out loan from the shelf, due back on day `due`, to a member or an outside borrower, with one line out. */
async function outLoan(s: Shelf, due: number, who: { accountId?: string, email?: string }): Promise<string> {
  const id = newId('kln')
  await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, responsible_account_id, borrower_name, borrower_email, starts_at, due_back_on, due_back_at, created_at, updated_at)
    VALUES (?, ?, ?, 'out', ?, ?, ?, ?, ?, ?, 0, 0)`, id, s.departmentId, who.accountId ? 'member' : 'outside', who.accountId ?? null, who.email ? 'Albany Players' : null, who.email ?? null, at(0), day(due), JAN_12 + (due + 1) * DAY)
  await rows('INSERT INTO inventory_loan_lines (id, loan_id, item_id, quantity, state, created_at, updated_at) VALUES (?, ?, ?, 1, \'out\', 0, 0)', newId('kll'), id, await item(s))
  return id
}

beforeAll(async () => {
  await ready()
  setAccessProvider({ ...testAccess, grants: async actor => (actor.accountId && holding.has(actor.accountId) ? [{ ability: holding.get(actor.accountId)!, via: 'role' }] : actor.grants ?? []) as never })
  const made = ok(await req('POST', '/api/core/venues', { name: 'Kit venue' }, person(['core.venue.manage'])))
  venueId = made.venueId
  spaceId = made.spaceId
})
afterAll(() => {
  setAccessProvider(testAccess)
  setClock(undefined)
})

describe('reminding borrowers (INV-24, R1, R3)', () => {
  it('reminds once before the due date, then on the first day late and every few days after', async () => {
    const s = await shelf()
    const me = await borrower()
    const loanId = await outLoan(s, 5, { accountId: me })
    const remindOn = async (d: number) => {
      setClock(at(d, 9))
      await run(unit => remindLoans(unit))
    }
    await remindOn(2)
    expect(await told('inventory.loan-due', { accountId: me })).toBe(0)
    await remindOn(3)
    await remindOn(3)
    await remindOn(4)
    expect(await told('inventory.loan-due', { accountId: me })).toBe(1)
    expect(await payload('inventory.loan-due', me)).toMatchObject({ loan: loanId, due: 'Sunday 17 January' })
    for (const d of [6, 6, 7, 8]) await remindOn(d)
    expect(await told('inventory.loan-overdue', { accountId: me })).toBe(1)
    await remindOn(9)
    expect(await told('inventory.loan-overdue', { accountId: me })).toBe(2)
    expect((await rows('SELECT last_reminded_on FROM inventory_loans WHERE id = ?', loanId))[0]).toEqual({ last_reminded_on: day(9) })
  })

  it('emails an outside borrower, and tells the department when hired-in kit is due back to its owner', async () => {
    const s = await shelf()
    await outLoan(s, 4, { email: 'props@albany.example' })
    const keeper = await holder('inventory.item.edit')
    const hired = await item(s)
    await rows('UPDATE inventory_items SET ownership = \'hired-in\', owner_name = \'Stage Hire Ltd\', owner_due_back_on = ? WHERE id = ?', day(8), hired)
    for (const d of [2, 3]) {
      setClock(at(d, 9))
      await run(unit => remindLoans(unit))
    }
    expect(await told('inventory.loan-due', { address: 'props@albany.example' })).toBe(1)
    expect(await told('inventory.hired-in-due', { accountId: keeper })).toBe(1)
    expect(await payload('inventory.hired-in-due', keeper)).toMatchObject({ owner: 'Stage Hire Ltd', item: hired })
  })

  it('tells thirty outside borrowers and of thirty hired-in items in the one run, within the unit\'s statement limit', async () => {
    const s = await shelf()
    const keeper = await holder('inventory.item.edit')
    const addresses = Array.from({ length: 30 }, (_, i) => `crew${i}@albany.example`)
    for (const email of addresses) await outLoan(s, 14, { email })
    const hired: string[] = []
    for (let i = 0; i < 30; i++) {
      const id = await item(s)
      await rows('UPDATE inventory_items SET ownership = \'hired-in\', owner_name = \'Stage Hire Ltd\', owner_due_back_on = ? WHERE id = ?', day(15), id)
      hired.push(id)
    }
    setClock(at(13, 9))
    await run(unit => remindLoans(unit))
    for (const address of addresses) expect(await told('inventory.loan-due', { address })).toBe(1)
    const loans = await rows<{ address: string, about: string }>('SELECT n.address, n.subject_type || \':\' || n.subject_id AS about FROM core_notifications n JOIN inventory_loans l ON l.id = n.subject_id AND l.borrower_email = n.address WHERE n.type_key = \'inventory.loan-due\' AND n.address IN (SELECT value FROM json_each(?))', JSON.stringify(addresses))
    expect(loans.filter(l => l.about.startsWith('inventory.loan:'))).toHaveLength(30)
    expect((await rows<{ n: number }>('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'inventory.hired-in-due\' AND account_id = ? AND subject_id IN (SELECT value FROM json_each(?))', keeper, JSON.stringify(hired)))[0]!.n).toBe(30)
  })
})

describe('telling people of decisions (part 5)', () => {
  it('tells the department of a request, the borrower of the answer, and the department when the borrower cancels', async () => {
    setClock(at(-30))
    const approver = await holder('inventory.loan.approve')
    const s = await shelf('members')
    const me = await borrower()
    const itemId = await item(s)
    const { loanIds: [first] } = ok(await req('POST', '/api/inventory/requests', { startsOn: day(2), dueBackOn: day(4), purpose: 'Ball', lines: [{ itemId }] }, person(['inventory.loan.request'], { accountId: me })))
    await deliver()
    expect(await told('inventory.loan-requested', { accountId: approver })).toBe(1)
    ok(await req('POST', `/api/inventory/loans/${first}/approve`, {}))
    await deliver()
    expect(await payload('inventory.loan-decided', me)).toMatchObject({ decision: 'approved', loan: first })
    const { loanIds: [second] } = ok(await req('POST', '/api/inventory/requests', { startsOn: day(5), dueBackOn: day(6), purpose: 'Party', lines: [{ itemId: await item(s) }] }, person(['inventory.loan.request'], { accountId: me })))
    ok(await req('POST', `/api/inventory/loans/${second}/cancel`, {}, person(['inventory.loan.request'], { accountId: me })))
    await deliver()
    expect(await told('inventory.request-cancelled', { accountId: approver })).toBe(1)
    expect(await told('inventory.loan-cancelled', { accountId: me })).toBe(0)
  })
})

describe('more time (INV-26, L10, I-17)', () => {
  it('lets the borrower ask, refuses a date another loan holds naming it, and extends to a free one', async () => {
    setClock(at(-30))
    const approver = await holder('inventory.loan.approve')
    const s = await shelf()
    const me = await borrower()
    const loanId = await outLoan(s, 5, { accountId: me })
    const [line] = await rows<{ item_id: string }>('SELECT item_id FROM inventory_loan_lines WHERE loan_id = ?', loanId)
    const later = newId('kln')
    await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, responsible_account_id, starts_at, due_back_on, due_back_at, created_at, updated_at)
      VALUES (?, ?, 'member', 'approved', ?, ?, ?, ?, 0, 0)`, later, s.departmentId, newId('acc'), at(8), day(10), JAN_12 + 11 * DAY)
    await rows('INSERT INTO inventory_loan_lines (id, loan_id, item_id, quantity, state, created_at, updated_at) VALUES (?, ?, ?, 1, \'promised\', 0, 0)', newId('kll'), later, line!.item_id)
    const owner = person([], { accountId: me })
    expect(code(await req('POST', `/api/inventory/loans/${loanId}/more-time`, { dueBackOn: day(4) }, owner))).toBe('inventory.loan.not-later')
    ok(await req('POST', `/api/inventory/loans/${loanId}/more-time`, { dueBackOn: day(9) }, owner))
    expect((await rows('SELECT more_time_on FROM inventory_loans WHERE id = ?', loanId))[0]).toEqual({ more_time_on: day(9) })
    expect(await told('inventory.loan-more-time', { accountId: approver })).toBe(1)
    const clash = await req('POST', `/api/inventory/loans/${loanId}/due-back`, { dueBackOn: day(9) })
    expect(code(clash)).toBe('inventory.loan.clash')
    expect(Object.values(detailOf(clash))).toEqual([`taken:${later}`])
    ok(await req('POST', `/api/inventory/loans/${loanId}/due-back`, { dueBackOn: day(7) }))
    expect((await rows('SELECT due_back_on, more_time_on FROM inventory_loans WHERE id = ?', loanId))[0]).toEqual({ due_back_on: day(7), more_time_on: null })
    expect(await payload('inventory.loan-more-time-answered', me)).toMatchObject({ answer: 'some of it', loan: loanId })
    ok(await req('POST', `/api/inventory/loans/${loanId}/more-time`, { dueBackOn: day(8) }, owner))
    ok(await req('DELETE', `/api/inventory/loans/${loanId}/more-time`, {}))
    expect(await payload('inventory.loan-more-time-answered', me)).toMatchObject({ answer: 'no' })
    expect(code(await req('DELETE', `/api/inventory/loans/${loanId}/more-time`, {}))).toBe('inventory.loan.no-ask')
  })
})

describe('following the production (INV-25, L9)', () => {
  async function production(days: number[]): Promise<string> {
    const id = newId('prd')
    await env.DB.prepare('INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, \'The Seagull\', \'own\', \'draft\', 1, 1, 0, 0, 0)').bind(id, id).run()
    for (const d of days) {
      await env.DB.prepare('INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, ends_at, operating_day, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, \'scheduled\', 0)')
        .bind(newId('perf'), id, venueId, spaceId, at(d, 19), at(d, 22), day(d)).run()
    }
    return id
  }
  async function productionLoan(s: Shelf, productionId: string, state: string, due: number): Promise<{ id: string, itemId: string }> {
    const id = newId('kln')
    const itemId = await item(s)
    await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, production_id, responsible_account_id, starts_at, due_back_on, due_back_at, due_back_set, created_at, updated_at)
      VALUES (?, ?, 'production', ?, ?, ?, ?, ?, ?, 'from-production', 0, 0)`, id, s.departmentId, state, productionId, newId('acc'), at(0), day(due), JAN_12 + (due + 1) * DAY)
    await rows('INSERT INTO inventory_loan_lines (id, loan_id, item_id, quantity, state, created_at, updated_at) VALUES (?, ?, ?, 1, ?, 0, 0)', newId('kll'), id, itemId, state === 'out' ? 'out' : 'promised')
    return { id, itemId }
  }

  it('moves its loans to the new last performance plus the grace, and keeps one whose kit is taken by then', async () => {
    setClock(at(-30))
    const approver = await holder('inventory.loan.approve')
    const [a, b] = [await shelf(), await shelf()]
    const productionId = await production([3, 4])
    const free = await productionLoan(a, productionId, 'approved', 11)
    const blocked = await productionLoan(b, productionId, 'out', 11)
    await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, responsible_account_id, starts_at, due_back_on, due_back_at, created_at, updated_at)
      VALUES ('kln_after', ?, 'member', 'approved', ?, ?, ?, ?, 0, 0)`, b.departmentId, newId('acc'), at(14), day(16), JAN_12 + 17 * DAY)
    await rows('INSERT INTO inventory_loan_lines (id, loan_id, item_id, quantity, state, created_at, updated_at) VALUES (?, \'kln_after\', ?, 1, \'promised\', 0, 0)', newId('kll'), blocked.itemId)
    await rows('UPDATE core_performances SET operating_day = ? WHERE production_id = ? AND operating_day = ?', day(9), productionId, day(4))
    await run(unit => followProduction(unit, productionId))
    const due = async (id: string) => (await rows<{ due_back_on: string }>('SELECT due_back_on FROM inventory_loans WHERE id = ?', id))[0]!.due_back_on
    expect([await due(free.id), await due(blocked.id)]).toEqual([day(16), day(11)])
    expect(await told('inventory.loan-dates-kept', { accountId: approver })).toBe(1)
  })

  it('cancels a cancelled production\'s loans not yet out, releasing their lines, and leaves one that is out', async () => {
    setClock(at(-30))
    const s = await shelf()
    const productionId = await production([3])
    const waiting = await productionLoan(s, productionId, 'approved', 10)
    const out = await productionLoan(s, productionId, 'out', 10)
    await run(unit => productionCancelled(unit, productionId))
    expect(await rows('SELECT id, state, cancel_reason FROM inventory_loans WHERE id IN (?, ?) ORDER BY id = ?', waiting.id, out.id, out.id)).toEqual([
      { id: waiting.id, state: 'cancelled', cancel_reason: 'production-cancelled' }, { id: out.id, state: 'out', cancel_reason: null },
    ])
    expect(await rows('SELECT state FROM inventory_loan_lines WHERE loan_id = ?', waiting.id)).toEqual([{ state: 'cancelled' }])
  })
})

describe('retention (INV-27, R5)', () => {
  it('erases a finished loan\'s borrower and notes past the period, keeping the row, and leaves a recent one', async () => {
    setClock(at(-30))
    const s = await shelf()
    const old = await outLoan(s, 1, { email: 'old@albany.example' })
    const recent = await outLoan(s, 2, { email: 'new@albany.example' })
    await rows('UPDATE inventory_loans SET state = \'returned\', returned_at = ?, purpose = \'Panto\' WHERE id = ?', at(-30) - 800 * DAY, old)
    await rows('UPDATE inventory_loans SET state = \'returned\', returned_at = ?, purpose = \'Panto\' WHERE id = ?', at(-31), recent)
    await run(unit => sweepRetention(unit))
    await run(unit => sweepRetention(unit))
    expect(await rows('SELECT borrower_name, borrower_email, purpose FROM inventory_loans WHERE id IN (?, ?) ORDER BY id = ?', old, recent, recent)).toEqual([
      { borrower_name: 'Former member', borrower_email: 'Former member', purpose: '[removed]' },
      { borrower_name: 'Albany Players', borrower_email: 'new@albany.example', purpose: 'Panto' },
    ])
  })
})
