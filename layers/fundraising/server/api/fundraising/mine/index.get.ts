// Your giving (A1): the signed-in donor's gifts and Gift Aid declarations.
import { defineRoute } from '#kit'
import { myGiving } from '../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (_event, { actor }) => myGiving(actor))
