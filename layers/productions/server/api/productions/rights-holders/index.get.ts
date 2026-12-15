// S11: the rights holders, archived ones last, with how many licences each is on.
import { defineRoute } from '#kit'
import { listHolders } from '../../../rights-holders'

export default defineRoute({ ability: 'productions.licence.manage', rateLimit: 'default' }, async () => ({ holders: await listHolders() }))
