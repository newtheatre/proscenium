// Screen 11 (PP-23): the spaces a show can be put in, with how each is set up for the board.
import { defineRoute } from '#kit'
import { planningSpaces } from '../../../spaces'

export default defineRoute({ ability: 'programme-planning.plan.manage', rateLimit: 'default' }, () => planningSpaces())
