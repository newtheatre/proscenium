// A production's document was signed off or lapsed (PD-17): document:<kind> closes, or reopens what it closed.
import { defineListener } from '#kit'
import { closeByRule, reopenByRule } from '../rules'

export default defineListener(async (event, unit) => {
  const { documentId, kind, recordType, recordId } = event.payload as { documentId: string, kind: string, recordType: string | null, recordId: string | null }
  if (recordType !== 'core.production' || !recordId) return
  const ref = `document:${kind}`
  const signed = event.name === 'governance.document.signed-off'
  if (signed) closeByRule(unit, recordId, ref, documentId)
  else reopenByRule(unit, recordId, ref)
  unit.audit({ action: 'update', record: ['core.production', recordId], detail: { kind, documentId, tasks: signed ? 'closed' : 'reopened' } })
})
