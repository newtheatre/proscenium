// Bar sales found by reference in the command palette (core.search-source).
import { defineRoute } from '#kit'
import { byReference } from '../../../search'

export default defineRoute({ ability: 'bar.sale.view', rateLimit: 'default' }, event => byReference(event))
