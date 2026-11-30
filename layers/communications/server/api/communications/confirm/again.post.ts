// COM-04: a confirm link that no longer works asks for a fresh one; sent only while the sign-up still waits.
import { defineRoute } from '#kit'
import { confirmAgain } from '../../../links'
import { tokenInput } from '../../../inputs'

export default defineRoute({ public: true, rateLimit: 'public-form', input: tokenInput }, async (_event, { input, unit }) => {
  await confirmAgain(unit.view(), input.token)
  return { sent: true }
})
