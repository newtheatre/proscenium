// Loans (S4, INV-19, INV-21): every loan of the departments this person may see the loans of, and
// the departments they may lend from straight away or issue at the desk, and the loan length offered.
import { defineRoute, refuse, useSetting } from '#kit'
import { listLoans } from '../../../loan-reading'
import { departmentsFor } from '../../../reading'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => {
  const departments = await departmentsFor(actor, 'inventory.loan.view')
  if (!departments.length) refuse('core.access.denied', 'You do not have permission to do this.', { status: 403, remedy: 'Ask an administrator for this permission.' })
  const [lending, issuing] = [await departmentsFor(actor, 'inventory.loan.approve'), await departmentsFor(actor, 'inventory.loan.issue')]
  const loanDays = Math.round((await useSetting('inventory.loans.default-length') as number) / 86_400) // not-policy: seconds in a day
  return { loans: await listLoans(departments.map(d => d.id)), departments, lending, issuing, loanDays }
})
