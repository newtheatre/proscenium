// Every period, open or closed, with its sealed totals.
import { can, defineRoute } from '#kit'
import { listPeriods } from '../../periods'
import { allPeriodTotals } from '../../close'

export default defineRoute({ ability: 'finance.ledger.view', rateLimit: 'default' }, async (_event, { actor }) => {
  const [periods, totals] = await Promise.all([listPeriods(), allPeriodTotals()])
  return {
    periods: periods.map(p => ({ ...p, ...(totals.get(p.id) ?? { debitsMinor: 0, creditsMinor: 0 }) })),
    // Whether the viewer may take the ledger away as a file, so the Ledger offers Export only then.
    canExport: (await can(actor, 'finance.ledger.export')).allowed,
  }
})
