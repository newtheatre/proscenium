// Telling people about loans (part 5, "Notification types"): the borrower by their account, or an
// outside borrower by email alone, and the department through whoever may approve its loans.
import { sql, type SQL } from 'drizzle-orm'
import { useDb, useSetting, type UnitView } from '#kit'
import { holdersOf, notify, notifyAddresses, operatingDayOf } from '#modules/core'
import { ERASED } from '#kit/db'
import { LOAN_SELECT, type Row } from './loan-reading'

export interface LoanFacts {
  id: string
  state: Row['state']
  department: string
  borrower: string
  accountId: string | null
  email: string | null
  starts: string
  due: string
  dueBackOn: string
  cancelReason: string | null
  declineNote: string | null
  moreTimeOn: string | null
}

type FactsRow = Row & { responsible_account_id: string | null, borrower_email: string | null, cancel_reason: string | null, decline_note: string | null, more_time_on: string | null }

/** A date as the messages write it: "Tuesday 12 January". */
export async function dayText(localDate: string): Promise<string> {
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.parse(`${localDate}T12:00:00Z`))
}

/** The loans a condition on `o` picks, with what any message about them says. */
export async function loanFacts(where: SQL): Promise<LoanFacts[]> {
  const rows = await useDb().all<FactsRow>(sql`SELECT x.*, o.responsible_account_id, o.borrower_email, o.cancel_reason, o.decline_note, o.more_time_on
    FROM (${sql.raw(LOAN_SELECT)} WHERE ${where}) x JOIN inventory_loans o ON o.id = x.id ORDER BY x.id`)
  const out: LoanFacts[] = []
  for (const r of rows) {
    out.push({
      id: r.id, state: r.state, department: r.department, borrower: r.borrower || ERASED.anonymise, accountId: r.responsible_account_id,
      email: r.borrower_email && r.borrower_email !== ERASED.anonymise ? r.borrower_email : null,
      starts: await dayText(await operatingDayOf(r.starts_at)), due: await dayText(r.due_back_on), dueBackOn: r.due_back_on,
      cancelReason: r.cancel_reason, declineNote: r.decline_note, moreTimeOn: r.more_time_on,
    })
  }
  return out
}

export interface Telling { loan: LoanFacts, variables: Record<string, string>, dedupeKey: string }

/** Each borrower in one set: account holders through notify, outside borrowers by email only. A loan with neither is told nothing. */
export async function tellBorrowers(unit: UnitView, type: string, tellings: Telling[]): Promise<void> {
  const accounts = tellings.filter(t => t.loan.accountId)
  if (accounts.length) await notify(unit, type, { to: accounts.map(t => ({ accountId: t.loan.accountId!, variables: t.variables, dedupeKey: t.dedupeKey })) })
  const outside = tellings.filter(t => !t.loan.accountId && t.loan.email)
  if (outside.length) await notifyAddresses(unit, type, { to: outside.map(t => ({ address: t.loan.email!, variables: t.variables, dedupeKey: t.dedupeKey, record: ['inventory.loan', t.loan.id] as [string, string] })) })
  for (const t of tellings) unit.audit({ action: 'create', record: ['inventory.loan', t.loan.id], detail: { notification: type } })
}

/** Whoever may approve the loan, which leaves out the borrower (L4). */
export async function tellDepartment(unit: UnitView, type: string, telling: Telling): Promise<void> {
  const to = await holdersOf('inventory.loan.approve', ['inventory.loan', telling.loan.id])
  if (!to.length) return
  await notify(unit, type, { to, variables: telling.variables, dedupeKey: telling.dedupeKey, subject: ['inventory.loan', telling.loan.id] })
  unit.audit({ action: 'create', record: ['inventory.loan', telling.loan.id], detail: { notification: type } })
}
