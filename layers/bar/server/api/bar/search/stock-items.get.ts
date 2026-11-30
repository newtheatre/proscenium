// Stock items found by name in the command palette (core.search-source).
import { defineRoute } from '#kit'
import { byName } from '../../../search'

export default defineRoute({ ability: 'bar.stock.view', rateLimit: 'default' }, event => byName(event, 'bar_stock_items'))
