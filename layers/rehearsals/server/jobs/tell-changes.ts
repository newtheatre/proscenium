// N2, N3: the people a published call's changes affect are told, once the changes have gathered.
import { defineJob } from '#kit'
import { tellChanges } from '../telling'

export default defineJob<{ callId: string }>(async (payload, unit) => {
  await tellChanges(unit, payload.callId)
})
