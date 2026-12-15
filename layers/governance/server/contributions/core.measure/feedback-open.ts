// Feedback open: reports new, acknowledged or forwarded, not yet done or dismissed (level, today only).
import { defineMeasure } from '#kit'
import { openFeedback } from '../../health'
import { levelToday } from '../../measures'

export default defineMeasure({
  label: 'governance.measures.feedback-open',
  unit: 'count',
  combine: 'level',
  by: [],
  ability: 'governance.feedback.triage',
  read: query => levelToday(query, async () => [{ keys: {}, value: await openFeedback() }]),
})
