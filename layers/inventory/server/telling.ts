// What each loan event tells whom (part 5): heard after the change commits, so the loan read here is
// the one the event is about. Each message has a dedupe key, so a job run twice tells nobody twice.
import { sql } from 'drizzle-orm'
import type { UnitView } from '#kit'
import { loanFacts, tellBorrowers, tellDepartment, type LoanFacts } from './messages'

export const oneLoan = async (loanId: string): Promise<LoanFacts | undefined> => (await loanFacts(sql`o.id = ${loanId}`))[0]

const WHY: Record<string, string> = {
  'by-staff': 'The department cancelled it.',
  'by-borrower': 'The borrower cancelled it.',
  'production-cancelled': 'The production was cancelled.',
  'item-withdrawn': 'The kit can no longer be lent.',
}

export async function loanRequested(unit: UnitView, loanId: string): Promise<void> {
  const loan = await oneLoan(loanId)
  if (!loan) return
  await tellDepartment(unit, 'inventory.loan-requested', {
    loan, dedupeKey: `requested:${loan.id}`,
    variables: { department: loan.department, borrower: loan.borrower, starts: loan.starts, due: loan.due, loan: loan.id },
  })
}

export async function loanDecided(unit: UnitView, loanId: string, decision: 'approved' | 'declined'): Promise<void> {
  const loan = await oneLoan(loanId)
  if (!loan) return
  const outcome = decision === 'approved'
    ? `Your loan of kit from ${loan.department} is agreed. Collect it from ${loan.starts}; it is due back by the end of ${loan.due}.`
    : `${loan.department} cannot lend this kit. ${loan.declineNote ?? 'They gave no reason.'}`
  await tellBorrowers(unit, 'inventory.loan-decided', [{ loan, dedupeKey: `decided:${loan.id}`, variables: { department: loan.department, decision, outcome, loan: loan.id } }])
}

/** The borrower, unless they cancelled it themselves; the department, unless it did. */
export async function loanCancelled(unit: UnitView, loanId: string): Promise<void> {
  const loan = await oneLoan(loanId)
  if (!loan || loan.state !== 'cancelled') return
  const why = WHY[loan.cancelReason ?? ''] ?? ''
  if (loan.cancelReason !== 'by-borrower')
    await tellBorrowers(unit, 'inventory.loan-cancelled', [{ loan, dedupeKey: `cancelled:${loan.id}`, variables: { department: loan.department, why, loan: loan.id } }])
  if (loan.cancelReason !== 'by-staff') {
    await tellDepartment(unit, 'inventory.request-cancelled', {
      loan, dedupeKey: `cancelled:${loan.id}`, variables: { department: loan.department, borrower: loan.borrower, why, loan: loan.id },
    })
  }
}
