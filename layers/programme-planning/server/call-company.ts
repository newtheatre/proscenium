// PP-42: the company a festival call's proposal named, read from the response as it stands when Companies asks.
import { first } from '#kit'
import { slotResponseAnswers } from '#modules/forms'
import { ENTRY_LIMITS } from '../shared/plans'
import { CALL_SLOT, callRef } from './call'

interface Node { kind?: string, id?: string, key?: string, items?: Node[] }
const idOf = (nodes: Node[], key: string): string | undefined => {
  for (const n of nodes) {
    const found = n.kind === 'question' && n.key === key ? n.id : n.items ? idOf(n.items, key) : undefined
    if (found) return found
  }
  return undefined
}

/** The entry's "Company or society" answer, trimmed, or null when it came from no call, the form has no such question, or it was left blank. */
export async function callCompanyName(entryId: string): Promise<string | null> {
  const prefix = callRef('')
  const sourceRef = (await first<{ sourceRef: string | null }>('SELECT source_ref AS sourceRef FROM programme_planning_entries WHERE id = ?', entryId))?.sourceRef
  if (!sourceRef?.startsWith(prefix)) return null
  const proposal = await slotResponseAnswers(CALL_SLOT, sourceRef.slice(prefix.length))
  const id = proposal && idOf(proposal.definition.pages.map(p => ({ items: p.items as Node[] })), 'company')
  const value = id ? proposal.answers.find(a => a.questionId === id)?.value : undefined
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, ENTRY_LIMITS.title) : null
}
