// The Live sheet practice's task: a hand-over note left for the next shift.
import { all, definePracticeChecks } from '#kit'

export default definePracticeChecks({
  note: async () => (await all('SELECT 1 FROM festival_day_notes LIMIT 1')).length > 0,
})
