// Every five minutes (part 3): each election whose time has come moves on, each in its own unit.
import { defineTask, inOwnUnits } from '#kit'
import { advance, dueElections } from '../timetable'

export default defineTask(async () => {
  await inOwnUnits(await dueElections(), advance, { event: 'elections.advance-failed', what: 'advance' })
})
