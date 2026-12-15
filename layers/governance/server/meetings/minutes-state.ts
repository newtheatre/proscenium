// The Minutes tab's state (GV-23.7): whether a version waits for approval, and whether the reader
// may give it. Kept apart from rows.ts, which the sign-off path imports.
import type { Actor } from '#kit'
import { documentPermissions } from '../register/detail'
import { requireDocument } from '../register/documents'
import type { MinutesState } from '../../shared/governance'

export async function minutesState(actor: Actor, documentId: string): Promise<MinutesState> {
  const doc = await requireDocument(documentId)
  const waiting = doc.latest !== null && doc.latest !== doc.current
  return { latest: doc.latest, waiting, maySignOff: waiting && (await documentPermissions(actor, doc)).maySignOff }
}
