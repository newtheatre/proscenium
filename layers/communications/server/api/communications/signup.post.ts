// COM-03: the sign-up component. Public, limited as a form and behind Turnstile; signed out, it always
// answers "check your email", whether or not the address was known.
import { defineRoute } from '#kit'
import { signUp } from '../../signup'
import { signupInput } from '../../inputs'

export default defineRoute({ public: true, rateLimit: 'public-form', protect: 'turnstile', idempotent: true, input: signupInput }, async (_event, { input, actor, unit }) =>
  signUp(unit.view(), input, actor.kind === 'person' ? actor.accountId ?? null : null))
