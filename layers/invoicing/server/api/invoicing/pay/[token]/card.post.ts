// IE-12: starts paying what the invoice owes by card, while the treasurer has card payment on.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { relyingParty } from '#modules/core'
import { payByCard } from '../../../../pay-online'

export default defineRoute({ public: true, tokens: ['token'], rateLimit: 'write', idempotent: true, input: z.object({ expectedOwedMinor: z.number().int().min(1) }).strict() }, async (event, { input }) =>
  payByCard(getRouterParam(event, 'token', { decode: true })!, (await relyingParty(event)).origin, input.expectedOwedMinor))
