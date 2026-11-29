// Sample set productions.show-report (PD-30): tonight's practice performance with front of house's
// curtain up already in the report, and two notes of the trainee's own, one an action.
import { definePracticeSample, wordsFrom } from '#kit'
import type { Actor } from '#kit'
import en from '../../../i18n/en-GB.json'
import { requirePerformance } from '../../show-reports'
import { prefillTiming } from '../../show-report-prefill'
import { addNote } from '../../show-report-writes'

const t = wordsFrom(en)

export default definePracticeSample({
  after: ['core.tonight'],
  async seed(unit, { accountId, results }) {
    const performance = await requirePerformance(results.tonight!)
    await prefillTiming(unit, { performanceId: performance.id, timingId: 'practice', kind: 'curtain_up', at: performance.startsAt })
    const trainee = { kind: 'person', accountId } as Actor
    await addNote(unit, trainee, performance, { departmentTermId: null, body: t('productions.practice.note-house'), action: false })
    await addNote(unit, trainee, performance, { departmentTermId: null, body: t('productions.practice.note-action'), action: true })
    return undefined
  },
})
