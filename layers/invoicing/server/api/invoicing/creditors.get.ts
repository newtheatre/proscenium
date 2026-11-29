// S5 We owe: approved bills not yet paid, by due date, and what the parent body has paid for bills.
import { defineRoute } from '#kit'
import { creditors, paidByParentBody } from '../../debtors'

export default defineRoute({ ability: 'invoicing.bill.view', rateLimit: 'default' }, async () => ({ ...await creditors(), parentBody: await paidByParentBody() }))
