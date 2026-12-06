// A declaration's answers, for its subject or a verifier at its course; a verifier's reading is audited (E5, K9).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { declarationAnswersFor } from '../../../../evidence'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
}, (event, { actor }) => declarationAnswersFor(actor, getRouterParam(event, 'id', { decode: true })!))
