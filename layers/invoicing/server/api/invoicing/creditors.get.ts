// S5 We owe: approved bills not yet paid, by due date.
import { defineRoute } from '#kit'
import { creditors } from '../../debtors'

export default defineRoute({ ability: 'invoicing.bill.view', rateLimit: 'default' }, async () => creditors())
