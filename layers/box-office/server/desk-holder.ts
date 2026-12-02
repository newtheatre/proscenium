// Who a ticket or pass is for at the till: the holder check for a type only some people may have, and
// applying to the access scheme at the desk.
import { can, first, refuse, requireAbility, useContext, type UnitView } from '#kit'
import { accountLabel, applyAtDesk, canonicalAccount, deskAccessForm, type AccessApplication, type DeskAccessForm } from '#modules/core'
import { holderVerdict } from './entitlement'
import { signing } from '#kit/signing'
import { sellableTypes } from './ticket-types'
import { DOOR_CODE_PURPOSE, signedPart } from './tickets'
import { doorCodeKind } from './door-codes'

export interface DeskHolder {
  accountId: string
  /** Who they are, as Identity names them, so the seller can see they have the right person. */
  label: string
  /** Whether they may have this ticket: met by their account, or not, with the source's words. */
  met: boolean
  reason: string | null
  /** Whether this seller may sell it to them anyway, having checked by hand. */
  mayOverride: boolean
  /**
   * Whether the seller may fill in the access scheme application with them, here at the till: the
   * ticket needs the scheme, such as a wheelchair space, and they have never applied. A submitted
   * application is enough to book, with the booking flagged for staff (Matt, 2026-11-17).
   */
  mayApply: boolean
}

/** A pass price only some people may have, in the shape the holder check reads. */
async function passPriceAsType(passPriceId: string): Promise<{ name: string, requirementRefs: string[], maxPerHolder: number } | undefined> {
  const row = await first<{ name: string, price: string, refs: string | null }>('SELECT y.name, p.name AS price, p.requirement_refs AS refs FROM box_office_pass_prices p JOIN box_office_pass_types y ON y.id = p.pass_type_id WHERE p.id = ? AND p.active = 1', passPriceId)
  return row ? { name: `${row.name} ${row.price}`, requirementRefs: row.refs ? JSON.parse(row.refs) as string[] : [], maxPerHolder: 1 } : undefined
}

/** A requirement the access scheme answers, such as core.access-scheme:wheelchair. */
const ACCESS_SCHEME = 'core.access-scheme:'

/**
 * The holder named for a ticket of a type with requirements, at the till (Matt, 17 November): by a
 * card scanned, such as a membership card, whose module says whose it is, or a person found by name.
 * Says whether they qualify, so the seller knows before taking payment; the sale checks again.
 */
export async function deskHolder(input: { performanceId: string, ticketTypeId?: string, passPriceId?: string, code?: string, accountId?: string }): Promise<DeskHolder> {
  const actor = useContext().actor
  await requireAbility(actor, 'box-office.order.sell', ['core.performance', input.performanceId])
  // A pass's price only some people may have is checked the same way (Matt, 19 November).
  const type = input.passPriceId ? await passPriceAsType(input.passPriceId) : (await sellableTypes()).get(input.ticketTypeId ?? '')
  if (!type || !type.requirementRefs.length) refuse('box-office.ticket-type.not-found', 'That kind of ticket does not need its holder named.', { status: 422 })
  let found: string | null = null
  if (input.code) {
    const parts = input.code.trim().split('.')
    const kind = parts.length === 4 ? await doorCodeKind(parts[0]!) : null // not-policy: kind, key id, code and signature
    const [k, keyId, random, signature] = parts as [string, string, string, string]
    if (!kind?.holder || !await signing.verify(DOOR_CODE_PURPOSE, keyId, signedPart(k, keyId, random), signature))
      refuse('box-office.desk.card-unknown', 'That is not a card we can read for this.', { status: 422, remedy: 'Find them by name instead.', fields: { holder: 'unknown' } })
    found = await kind.holder(random)
    if (!found) refuse('box-office.desk.card-unknown', 'That card is not known.', { status: 422, remedy: 'Find them by name instead.', fields: { holder: 'unknown' } })
  }
  else if (input.accountId) {
    found = input.accountId
  }
  else {
    refuse('box-office.desk.bad-input', 'Scan their card or find them by name.', { status: 422 })
  }
  const accountId = await canonicalAccount(found!)
  const verdict = await holderVerdict(input.performanceId, type, accountId)
  const what = input.passPriceId ? `the ${type.name} price` : `${type.name} tickets`
  return {
    accountId,
    label: await accountLabel(accountId),
    met: !!verdict.met,
    reason: verdict.met ? null : verdict.reason ?? (verdict.unavailable ? `${what} cannot be checked just now.` : `This person does not qualify for ${what}, as far as we can tell.`),
    mayOverride: !verdict.met && (await can(actor, 'box-office.ticket-type.override-requirement', ['core.performance', input.performanceId])).allowed,
    mayApply: !verdict.met && type.requirementRefs.some(r => r.startsWith(ACCESS_SCHEME)) && accountId !== actor.accountId && (await deskAccessForm(accountId))?.applied === false,
  }
}

/**
 * The access scheme's application form for a seller to fill in with somebody at the till, found in
 * the till's own box. Asks the sell ability of the performance being sold. Refused while the scheme
 * is off; says only whether they have applied, never what they said.
 */
export async function deskAccessApplication(input: { performanceId: string, accountId: string }): Promise<DeskAccessForm & { accountId: string, label: string }> {
  const actor = useContext().actor
  await requireAbility(actor, 'box-office.order.sell', ['core.performance', input.performanceId])
  const accountId = await canonicalAccount(input.accountId)
  const form = await deskAccessForm(accountId)
  if (!form) refuse('core.not-found', 'The access scheme is not open.', { status: 404 })
  return { accountId, label: await accountLabel(accountId), ...form }
}

/** Sends that application, as made by staff, under the seller's ability to sell the performance. */
export async function deskApplyForAccess(unit: UnitView, input: { performanceId: string, accountId: string, application: AccessApplication }): Promise<{ status: string }> {
  const actor = useContext().actor
  await requireAbility(actor, 'box-office.order.sell', ['core.performance', input.performanceId])
  return applyAtDesk(unit, actor, await canonicalAccount(input.accountId), input.application, 'box-office.order.sell')
}
