// Daily: removes day notes once festival.sheet.notes-keep-for has passed since their festival's last day.
import { defineTask, today, useSetting } from '#kit'
import { pruneNotes } from '../sheets'

const DAY_SECONDS = 86_400 // not-policy: seconds in a day

export default defineTask(async (unit) => {
  const keepFor = Number(await useSetting('festival.sheet.notes-keep-for'))
  pruneNotes(unit, await today(), Math.floor(keepFor / DAY_SECONDS))
})
