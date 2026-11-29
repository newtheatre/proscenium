// Loans out past their due-back day, beside the kit desk and on the home card.
import type { Actor } from '#kit'
import { loansOverdue } from '../../counting'

export default { value: (actor: Actor) => loansOverdue(actor) }
