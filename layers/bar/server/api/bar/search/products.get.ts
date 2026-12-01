// Products found by name in the command palette (core.search-source).
import { defineRoute } from '#kit'
import { byName } from '../../../search'

export default defineRoute({ ability: 'bar.product.manage', rateLimit: 'default' }, event => byName(event, 'bar_products'))
