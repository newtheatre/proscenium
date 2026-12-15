// COM-04: pressing the button on the confirm page makes the pending subscription subscribed (T1).
import { defineRoute } from '#kit'
import { confirm } from '../../../links'
import { tokenInput } from '../../../inputs'

export default defineRoute({ public: true, rateLimit: 'public-form', input: tokenInput }, async (_event, { input, unit }) => confirm(unit.view(), input.token))
