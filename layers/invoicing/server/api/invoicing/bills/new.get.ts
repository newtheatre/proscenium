// What a new bill may be coded with.
import { defineRoute } from '#kit'
import { billChoices } from '../../../bills'
import { budgetLineChoices } from '../../../cost-coding'

export default defineRoute({ ability: 'invoicing.bill.log', rateLimit: 'default' }, async () => ({ choices: { ...await billChoices(), budgetLines: await budgetLineChoices() } }))
