// Loan requests waiting for a decision, beside Loans and on the home card.
import type { Actor } from '#kit'
import { loansRequested } from '../../counting'

export default { value: (actor: Actor) => loansRequested(actor) }
