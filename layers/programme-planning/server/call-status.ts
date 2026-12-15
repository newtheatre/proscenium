// Where a season's call is (screen 2, PP-37): open until when, not open yet, paused or closed, from the
// form attached in its slot. Null while no published form is attached.
import { nowMs } from '#kit'
import type { Actor } from '#kit'
import { slotForms } from '#modules/forms'
import type { CallStatus } from '../shared/plans'
import { CALL_SLOT } from './call'

const SHUT = new Set(['closed', 'full'])

export async function callStatus(actor: Actor, seasonId: string): Promise<CallStatus | null> {
  const form = (await slotForms(CALL_SLOT, seasonId, actor)).forms[0]
  if (!form) return null
  const at = nowMs()
  const { opensAt, closesAt } = form
  const phase = form.state === 'paused'
    ? 'paused'
    : opensAt !== null && at < opensAt
      ? 'not-yet'
      : (closesAt !== null && at >= closesAt) || SHUT.has(form.state) ? 'closed' : 'open'
  return { phase, opensAt, closesAt }
}
