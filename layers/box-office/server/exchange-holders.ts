// Who exchanged tickets are for (BO-20, BO-54): a kept type keeps its holder, a change to a type with
// requirements is checked as the desk checks it, and the holder's limit holds on the new night.
import { all, refuse, type UnitView } from '#kit'
import { canonicalAccount } from '#modules/core'
import { entitle, holderLimit, holderVerdict, type Entitled } from './entitlement'
import type { LineRow, OrderRow } from './orders'
import { listTicketTypes, type TicketType } from './ticket-types'

export const UNHELD = { requirementRef: null, requirementAccountId: null, requirementEvidenceId: null }
export type Held = Record<keyof typeof UNHELD, string | null>

interface Moving { line: LineRow, ticketTypeId: string }

export interface Holders {
  /** What each new line carries, in the order of the moves. */
  held: Held[]
  /** The desk's check of the changes to a type with requirements: their override's audit and limits. */
  entitled: Entitled | null
}

const typeMap = async (): Promise<Map<string, TicketType>> => new Map((await listTicketTypes()).map(t => [t.id, t]))

async function heldBy(lines: LineRow[]): Promise<Map<string, Held>> {
  const rows = await all<{ id: string, requirement_ref: string | null, requirement_account_id: string | null, requirement_evidence_id: string | null }>(
    'SELECT id, requirement_ref, requirement_account_id, requirement_evidence_id FROM box_office_order_lines WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(lines.map(l => l.id)))
  return new Map(rows.map(r => [r.id, { requirementRef: r.requirement_ref, requirementAccountId: r.requirement_account_id, requirementEvidenceId: r.requirement_evidence_id }]))
}

/** Reads only, refusing what the desk would. `stored` is what a till exchange decided when it held its seats. */
export async function holdersFor(order: Pick<OrderRow, 'account_id'>, moves: Moving[], performanceId: string, options: { by: string | null, stored?: (Held | undefined)[] }): Promise<Holders> {
  const old = await heldBy(moves.map(m => m.line))
  const held = moves.map((m, i) => options.stored?.[i] ?? (m.ticketTypeId === m.line.ticket_type_id ? old.get(m.line.id) ?? UNHELD : UNHELD))
  if (options.stored) return { held, entitled: null }
  const types = await typeMap()
  const changed = moves.flatMap((m, i) => m.ticketTypeId !== m.line.ticket_type_id && types.get(m.ticketTypeId)?.requirementRefs.length ? [i] : [])
  if (!changed.length) return { held, entitled: null }
  // A ticket that needs its holder named is the booking's buyer's, as on a change at the desk.
  const holder = order.account_id ? await canonicalAccount(order.account_id) : null
  const entitled = await entitle(performanceId, changed.map(i => ({ ticketTypeId: moves[i]!.ticketTypeId })), types, { channel: options.by ? 'desk' : 'online', account: holder })
  changed.forEach((i, j) => {
    const met = entitled.requirements[j]
    held[i] = { requirementRef: met?.ref ?? null, requirementAccountId: met?.accountId ?? null, requirementEvidenceId: met?.evidence ?? null }
  })
  return { held, entitled }
}

/** Each holder's limit on the night the tickets move to, over every new line in their name; one checked by hand has none, as at the desk. */
export async function holderLimits(performanceId: string, moves: { ticketTypeId: string }[], held: Held[], by: string | null): Promise<(unit: UnitView) => void> {
  const types = await typeMap()
  const groups = new Map<string, { type: TicketType, account: string, adding: number }>()
  moves.forEach((m, i) => {
    const { requirementRef, requirementAccountId } = held[i]!
    const type = types.get(m.ticketTypeId)
    if (!type || !requirementRef || !requirementAccountId) return
    const key = `${type.id} ${requirementAccountId}`
    groups.set(key, { type, account: requirementAccountId, adding: (groups.get(key)?.adding ?? 0) + 1 })
  })
  const checks: ((unit: UnitView) => void)[] = []
  const who = by ? 'This person' : 'You'
  for (const { type, account, adding } of groups.values()) {
    const limit = (await holderVerdict(performanceId, type, account)).met?.limit ?? type.maxPerHolder
    const tooMany = {
      code: 'box-office.requirement.limit',
      reason: limit === 0 ? `${who} cannot have ${type.name} tickets for that performance.` : `${who} can have at most ${limit} ${type.name} ${limit === 1 ? 'ticket' : 'tickets'} for that performance, counting any already held.`,
      remedy: 'Exchange fewer of them, or choose another performance.',
    }
    if (adding > limit) refuse(tooMany.code, tooMany.reason, { status: 422, remedy: tooMany.remedy })
    checks.push(unit => holderLimit(unit, { performanceId, typeId: type.id, account, adding, limit }, tooMany))
  }
  return unit => checks.forEach(check => check(unit))
}
