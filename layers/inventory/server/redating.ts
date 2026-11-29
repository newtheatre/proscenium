// Moving a loan's due date (L9, L10). Every promised and out line must still fit the new window
// under C1 to C6, and the statement that moves the date carries the check, as a promise does (I7).
import { sql, type SQL } from 'drizzle-orm'
import { all, nowMs, refuse, type UnitView } from '#kit'
import { dayBounds, operatingDayOf } from '#modules/core'
import { checkLength } from './lending'
import type { Loan } from './loans'
import { dayText, loanFacts, tellBorrowers, tellDepartment } from './messages'
import { diaries } from './diaries'
import type { Diary } from './points/diary'
import { CLASH, heldSql, usableSql, whyNotFree } from './promise'
import { productionDueBack } from './pull-lists'
import { oneLoan } from './telling'

const MOVED = { code: 'inventory.loan.moved', reason: 'Someone else has just changed this loan.', remedy: 'Look at the loan again.' }

// Each line `m` is judged over its own loan's window, from its start to the new close.
const startOf = sql`(SELECT s.starts_at FROM inventory_loans s WHERE s.id = m.loan_id)`
const departmentOf = sql`(SELECT s.department_id FROM inventory_loans s WHERE s.id = m.loan_id)`
const ownSql = sql`(SELECT sum(x.quantity - coalesce(x.returned_quantity, 0)) FROM inventory_loan_lines x
  WHERE x.loan_id = m.loan_id AND x.item_id = m.item_id AND x.state IN ('promised', 'out'))`

/** No promised or out line of the loan would be unusable, or held twice, if the loan ran to `to`. */
export function fitsSql(loanId: SQL | string, to: number, today: string, diary: Diary[] = []): SQL {
  const w = { from: startOf, to, startDay: today, diary }
  return sql`NOT EXISTS (SELECT 1 FROM inventory_loan_lines m WHERE m.loan_id = ${loanId} AND m.state IN ('promised', 'out') AND m.item_id IS NOT NULL
    AND NOT (${usableSql(sql`m.item_id`, departmentOf, w)}
      AND (SELECT q.quantity FROM inventory_items q WHERE q.id = m.item_id) >= ${ownSql} + ${heldSql(sql`m.item_id`, w, { loanId: sql`m.loan_id` })}))`
}

/** I-17: names each line in the way and the loans that hold it, before the statement refuses. */
async function refuseTaken(loan: Loan, to: number, today: string): Promise<void> {
  const lines = await all<{ id: string, item_id: string, left: number }>(`SELECT id, item_id, quantity - coalesce(returned_quantity, 0) AS left FROM inventory_loan_lines
    WHERE loan_id = ? AND state IN ('promised', 'out') AND item_id IS NOT NULL`, loan.id)
  const failing: Record<string, string> = {}
  for (const l of lines) {
    const why = await whyNotFree({ itemId: l.item_id, quantity: l.left, departmentId: loan.departmentId, window: { from: loan.startsAt, to, startDay: today, diary: await diaries() }, except: { loanId: loan.id } })
    if (why) failing[l.id] = why.reason === 'taken' ? `taken:${why.loanIds.join(',')}` : why.reason
  }
  if (Object.keys(failing).length) refuse(CLASH.code, 'Something on this loan is promised elsewhere by then.', { status: 409, detail: failing, remedy: 'Choose an earlier date, or take that line off.' })
}

/** L10: the department sets a new due date, answering any ask for more time. */
export async function extendLoan(unit: UnitView, loan: Loan, dueBackOn: string): Promise<void> {
  if (!['requested', 'approved', 'out'].includes(loan.state)) refuse('inventory.loan.wrong-state', `A ${loan.state} loan's dates cannot change.`, { status: 409 })
  const startDay = await operatingDayOf(loan.startsAt)
  if (dueBackOn < startDay) refuse('inventory.loan.backwards', 'It cannot be due back before it goes out.', { status: 422 })
  await checkLength(startDay, dueBackOn)
  const to = (await dayBounds(dueBackOn)).end
  const today = await operatingDayOf(nowMs())
  await refuseTaken(loan, to, today)
  const facts = (await oneLoan(loan.id))!
  const diary = await diaries()
  unit.add(sql`UPDATE inventory_loans SET due_back_on = ${dueBackOn}, due_back_at = ${to}, due_back_set = 'by-person', more_time_on = NULL, updated_at = ${nowMs()}
    WHERE id = ${loan.id} AND state IN ('requested', 'approved', 'out') AND starts_at < ${to} AND ${fitsSql(loan.id, to, today, diary)}`).expect(1, CLASH)
  if (!facts.moreTimeOn) return
  const answer = dueBackOn >= facts.moreTimeOn ? 'yes' : 'some of it'
  await tellBorrowers(unit, 'inventory.loan-more-time-answered', [{
    loan: facts, dedupeKey: `more-time:${loan.id}:${facts.moreTimeOn}`, variables: { department: facts.department, answer, due: await dayText(dueBackOn), loan: loan.id },
  }])
}

/** L10: the borrower, or anyone else who sees the loan, asks the department for a later date. */
export async function askMoreTime(unit: UnitView, loan: Loan, wanted: string): Promise<void> {
  if (loan.state !== 'approved' && loan.state !== 'out') refuse('inventory.loan.wrong-state', 'More time can be asked for once a loan is agreed.', { status: 409 })
  if (wanted <= loan.dueBackOn) refuse('inventory.loan.not-later', 'Ask for a date after the one it is due back.', { status: 422 })
  await checkLength(await operatingDayOf(loan.startsAt), wanted)
  unit.add(sql`UPDATE inventory_loans SET more_time_on = ${wanted}, updated_at = ${nowMs()} WHERE id = ${loan.id} AND state IN ('approved', 'out') AND due_back_on < ${wanted}`).expect(1, MOVED)
  const facts = (await oneLoan(loan.id))!
  await tellDepartment(unit, 'inventory.loan-more-time', {
    loan: facts, dedupeKey: `more-time:${loan.id}:${wanted}`,
    variables: { department: facts.department, borrower: facts.borrower, due: facts.due, wanted: await dayText(wanted), loan: loan.id },
  })
}

/** L10: the department says no; the loan keeps its date. */
export async function refuseMoreTime(unit: UnitView, loan: Loan): Promise<void> {
  const facts = (await oneLoan(loan.id))!
  if (!facts.moreTimeOn) refuse('inventory.loan.no-ask', 'Nobody has asked for more time on this loan.', { status: 409 })
  unit.add(sql`UPDATE inventory_loans SET more_time_on = NULL, updated_at = ${nowMs()} WHERE id = ${loan.id} AND more_time_on = ${facts.moreTimeOn}`).expect(1, MOVED)
  await tellBorrowers(unit, 'inventory.loan-more-time-answered', [{
    loan: facts, dedupeKey: `more-time:${loan.id}:${facts.moreTimeOn}`, variables: { department: facts.department, answer: 'no', due: facts.due, loan: loan.id },
  }])
}

const following = (productionId: string, due: string) => sql`o.production_id = ${productionId} AND o.due_back_set = 'from-production'
  AND o.state IN ('draft', 'requested', 'approved', 'out') AND o.due_back_on <> ${due}`

/**
 * L9: the production's loans that follow its dates move set-wise to the new last performance plus
 * the grace. One that would break C1 keeps its date, and its department is told.
 */
export async function followProduction(unit: UnitView, productionId: string): Promise<void> {
  const due = await productionDueBack(productionId)
  if (!due) return
  const to = (await dayBounds(due)).end
  const today = await operatingDayOf(nowMs())
  const diary = await diaries()
  const kept = await loanFacts(sql`${following(productionId, due)} AND NOT (o.starts_at < ${to} AND ${fitsSql(sql`o.id`, to, today, diary)})`)
  unit.add(sql`UPDATE inventory_loans AS o SET due_back_on = ${due}, due_back_at = ${to}, updated_at = ${nowMs()}
    WHERE ${following(productionId, due)} AND o.starts_at < ${to} AND ${fitsSql(sql`o.id`, to, today, diary)}`)
  const wanted = await dayText(due)
  for (const loan of kept) {
    await tellDepartment(unit, 'inventory.loan-dates-kept', {
      loan, dedupeKey: `dates-kept:${loan.id}:${due}`,
      variables: { department: loan.department, borrower: loan.borrower, due: loan.due, wanted, loan: loan.id },
    })
  }
}

/** L9: a cancelled production cancels its loans not yet out; the listener on the event tells people. */
export async function productionCancelled(unit: UnitView, productionId: string): Promise<void> {
  const waiting = sql`production_id = ${productionId} AND state IN ('draft', 'requested', 'approved')`
  const loans = await all<{ id: string, department_id: string }>('SELECT id, department_id FROM inventory_loans WHERE production_id = ? AND state IN (\'draft\', \'requested\', \'approved\')', productionId)
  if (!loans.length) return
  const at = nowMs()
  unit.add(sql`UPDATE inventory_loan_lines SET state = 'cancelled', updated_at = ${at} WHERE state IN ('wanted', 'listed', 'promised')
    AND loan_id IN (SELECT id FROM inventory_loans WHERE ${waiting})`)
  unit.add(sql`UPDATE inventory_loans SET state = 'cancelled', cancel_reason = 'production-cancelled', more_time_on = NULL, updated_at = ${at} WHERE ${waiting}`)
  unit.announce('inventory.loan.cancelled', loans.map(l => ({ payload: { loanId: l.id, departmentId: l.department_id }, record: ['inventory.loan', l.id] as const })))
}
