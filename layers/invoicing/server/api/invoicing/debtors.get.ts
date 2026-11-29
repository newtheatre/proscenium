// S5 Owed to us: each party's open invoices, aged (IE-18), and whether the viewer may see the We owe tab.
import { can, defineRoute } from '#kit'
import { debtors } from '../../debtors'

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default' }, async (_event, { actor }) => ({ ...await debtors(), canSeeBills: (await can(actor, 'invoicing.bill.view')).allowed }))
