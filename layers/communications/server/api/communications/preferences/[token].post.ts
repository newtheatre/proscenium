// The preferences page saved, every change at once; the link then stops working (COM-07).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { savePreferences } from '../../../links'
import { preferencesInput } from '../../../inputs'

export default defineRoute({ public: true, rateLimit: 'public-form', tokens: ['token'], input: preferencesInput }, async (event, { input, unit }) => {
  await savePreferences(unit.view(), getRouterParam(event, 'token') ?? '', input.changes)
  return { saved: true }
})
