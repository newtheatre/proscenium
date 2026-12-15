// PD-23: an own production's rights before it is published. Refuse stops core's publish naming the
// licences not secured; warn lets it through, and the readiness line stays needed either way.
import { all, first, useSetting } from '#kit'
import type { ChangeGuard, RecordCheck } from '#modules/core'
import { isSecured, SECURED_STATES } from '../shared/rights'

const rightsTab = (id: string) => `/console/programme/productions/${id}?tab=productions.rights`

/** Null for a production that is not the theatre's own; otherwise its standing licences. */
async function ownLicences(productionId: string): Promise<{ workTitle: string, state: string }[] | null> {
  const production = await first<{ kind: string }>('SELECT kind FROM core_productions WHERE id = ?', productionId)
  if (production?.kind !== 'own') return null
  return all<{ workTitle: string, state: string }>(
    "SELECT work_title AS workTitle, state FROM productions_licences WHERE production_id = ? AND state <> 'withdrawn' ORDER BY created_at, id", productionId)
}

export const publishGuard: ChangeGuard = {
  async check(change) {
    if (change.kind !== 'publish' || change.record.type !== 'core.production') return { allowed: true }
    if (await useSetting('productions.rights.publish-without-licence') !== 'refuse') return { allowed: true }
    const licences = await ownLicences(change.record.id)
    if (!licences || isSecured(licences.map(l => l.state))) return { allowed: true }
    const open = licences.filter(l => !(SECURED_STATES as readonly string[]).includes(l.state)).map(l => l.workTitle)
    const reason = open.length
      ? `The rights are not secured yet: the licence for ${open.join(', ')} is not granted.`
      : 'No licence is recorded for this production yet.'
    return { allowed: false, code: 'productions.rights.not-secured', reason, link: rightsTab(change.record.id) }
  },
}

export const rightsSecuredCheck: RecordCheck = {
  record: 'core.production',
  ability: 'productions.licence.view',
  order: 60, // not-policy: the line's place in the list, after core's own
  async check(productionId) {
    const licences = await ownLicences(productionId)
    if (!licences) return null
    const done = isSecured(licences.map(l => l.state))
    return { done, sentence: done ? 'Rights secured' : 'Rights not secured', link: rightsTab(productionId), needed: true }
  },
}
