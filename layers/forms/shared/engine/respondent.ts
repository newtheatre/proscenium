// The respondent item (types.ts, Respondent): where a form that records who answers asks somebody
// signed out for their address. One per form, anywhere outside a repeating group; checks.ts refuses
// anything that could hide or skip it.
import type { Answers, Definition, Question, Respondent } from './types'

export const RESPONDENT_ID = 'respondent'

export interface Placed { item: Respondent, page: number, index: number }

/** Every respondent item, in order. A form that is right has one, or none when it is anonymous. */
export function respondentsOf(def: Definition): Placed[] {
  const out: Placed[] = []
  def.pages.forEach((page, p) => page.items.forEach((item, index) => {
    if (item.kind === 'respondent') out.push({ item, page: p, index })
  }))
  return out
}
export const respondentOf = (def: Definition): Placed | null => respondentsOf(def)[0] ?? null

function freeId(def: Definition): string {
  const taken = new Set<string>([...(def.calculations ?? []).map(c => c.id), ...(def.endings ?? []).map(e => e.id)])
  for (const page of def.pages) {
    taken.add(page.id)
    for (const item of page.items) {
      taken.add(item.id)
      if (item.kind === 'row' || item.kind === 'group') for (const q of item.items) taken.add(q.id)
    }
  }
  let id = RESPONDENT_ID
  for (let n = 2; taken.has(id); n++) id = `${RESPONDENT_ID}-${n}`
  return id
}

/**
 * The definition as its form's setting says it must be: with a respondent item where the form
 * records who answers, and none where it is anonymous. One added goes at the top of the first page,
 * where the address was asked before the item existed. The same object comes back when nothing changes.
 */
export function withRespondent(def: Definition, asks: boolean): Definition {
  const has = respondentsOf(def).length > 0
  if (asks === has) return def
  if (!asks) return { ...def, pages: def.pages.map(p => ({ ...p, items: p.items.filter(i => i.kind !== 'respondent') })) }
  const [first, ...rest] = def.pages
  return { ...def, pages: [{ ...first!, items: [{ kind: 'respondent', id: freeId(def) }, ...first!.items] }, ...rest] }
}

/** The respondent item as the email question it is answered as. `words` stand in for a label or help the author left out. */
export function respondentQuestion(item: Respondent, words: { label: string, help: string } = { label: '', help: '' }): Question {
  const help = item.help?.trim() || words.help
  return { kind: 'question', id: item.id, key: item.id, type: 'email', label: item.label?.trim() || words.label, ...(help ? { help } : {}), required: true, dataClass: 'personal' }
}

/** The address a guest gave, trimmed and in lower case, from the answers the engine kept. Null when none was asked. */
export function respondentAddress(def: Definition, answers: Answers): string | null {
  const placed = respondentOf(def)
  const value = placed ? answers[placed.item.id] : undefined
  return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null
}

/** The answers without the address, which is kept on the response and never as an answer. */
export function withoutRespondent(def: Definition, answers: Answers): Answers {
  const out = { ...answers }
  for (const { item } of respondentsOf(def)) Reflect.deleteProperty(out, item.id)
  return out
}
