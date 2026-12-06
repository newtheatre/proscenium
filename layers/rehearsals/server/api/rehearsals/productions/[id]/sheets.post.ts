// S1 to S3 (RH-26): issue a call sheet for a window, publishing its drafts and telling each person their own calls.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { sheetInput } from '../../../../../shared/calls'
import { issueSheet } from '../../../../sheets'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: sheetInput,
}, async (event, { input, unit, actor }) => issueSheet(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input))
