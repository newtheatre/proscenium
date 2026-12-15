// Every 15 minutes: finished calls become Done, long-past drafts go, reminders and nudges are sent.
import { defineTask } from '#kit'
import { sweep } from '../sweep'

export default defineTask(async (unit) => {
  await sweep(unit)
})
