// The outlet's sell requirement (BAR-23; part 3, "Who may sell at an outlet"): a requirement reference
// checked through the kit for the seller, with an unavailable source counting as met so a switched-off
// module never closes the bar. A manager may allow one seller for one opening, never themselves.
import { z } from 'zod'
import { first, newId, nowMs, refuse, requireAbility, requirements, type Actor, type RequirementAnswer, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'

/** Where a requirement may come from: anything but the access scheme, which is about customers. */
export const offeredForSelling = (source: string): boolean => source !== 'core.access-scheme'

/** Refuses a reference no switched-on source or declared fact recognises. */
export async function knownRequirement(ref: string | null | undefined): Promise<void> {
  if (!ref) return
  if (!(await requirements.describe([ref]))[ref]) refuse('bar.outlet.requirement-unknown', 'That requirement is not one the site knows.', { status: 422, fields: { sellRequirement: 'unknown' } })
}

/** Whether this seller may sell at the outlet now: met, overridden for its open opening, or no requirement. */
export interface SellerVerdict { required: boolean, met: boolean, unavailable: boolean, overridden: boolean, reason?: string, remedy?: { label: string, to: string } }

export async function sellerVerdict(outletId: string, accountId: string | null): Promise<SellerVerdict> {
  const outlet = await first<{ ref: string | null }>('SELECT sell_requirement AS ref FROM bar_outlets WHERE id = ?', outletId)
  if (!outlet?.ref) return { required: false, met: true, unavailable: false, overridden: false }
  const [answer] = await requirements.check({ accounts: [accountId], refs: [outlet.ref], record: ['bar.outlet', outletId], whenUnavailable: 'met' }) as RequirementAnswer[]
  if (answer?.verdict === 'met') return { required: true, met: true, unavailable: !!answer.unavailable, overridden: false }
  const overridden = !!accountId && !!await first(
    `SELECT 1 FROM bar_sell_overrides v JOIN bar_openings o ON o.id = v.opening_id
      WHERE o.outlet_id = ?1 AND o.state = 'open' AND v.account_id IN (${accountScopeSql('?2')})`, // not-policy: numbered parameters
    outletId, accountId,
  )
  return { required: true, met: overridden, unavailable: false, overridden, reason: answer?.reason, remedy: answer?.remedy }
}

/** Refuses a seller who does not meet the outlet's requirement, with the source's reason and remedy. */
export async function requireSeller(outletId: string, actor: Actor): Promise<void> {
  const verdict = await sellerVerdict(outletId, actor.accountId ?? null)
  if (verdict.met) return
  refuse('bar.sale.requirement-not-met', verdict.reason ?? 'You do not meet what this outlet asks of its sellers.', {
    status: 403,
    remedy: verdict.remedy?.label ?? 'Ask the bar manager, who can allow you for this opening.',
  })
}

export const overrideInput = z.object({ accountId: z.string().min(1).max(64) }).strict() // not-policy: an id's length

const NOT_TRADING = { code: 'bar.override.not-trading', reason: 'This outlet is not trading, so there is no opening to allow anyone for.', remedy: 'Allow them once the outlet is open.' }

/** Allows a seller who does not meet the requirement to sell at the outlet for its open opening. */
export async function allowSeller(unit: UnitView, actor: Actor, outletId: string, input: z.infer<typeof overrideInput>): Promise<{ openingId: string }> {
  await requireAbility(actor, 'bar.sale.override-requirement', ['bar.outlet', outletId])
  const opening = await first<{ id: string }>("SELECT id FROM bar_openings WHERE outlet_id = ? AND state = 'open'", outletId)
  if (!opening) refuse(NOT_TRADING.code, NOT_TRADING.reason, { status: 409, remedy: NOT_TRADING.remedy })
  const self = await first(`SELECT 1 WHERE ?1 IN (${accountScopeSql('?2')})`, input.accountId, actor.accountId ?? '') // not-policy: numbered parameters
  if (self) refuse('bar.override.self', 'You cannot allow yourself.', { status: 403, remedy: 'Ask another manager.' })
  const id = newId('bsov')
  unit.add({
    sql: `INSERT INTO bar_sell_overrides (id, opening_id, account_id, allowed_by, created_at)
          SELECT ?1, o.id, ?2, ?3, ?4 FROM bar_openings o WHERE o.id = ?5 AND o.state = 'open'
             AND ?2 NOT IN (${accountScopeSql('?3')})
             AND NOT EXISTS (SELECT 1 FROM bar_sell_overrides WHERE opening_id = ?5 AND account_id IN (${accountScopeSql('?2')}))`, // not-policy: numbered parameters
    params: [id, input.accountId, actor.accountId ?? null, nowMs(), opening!.id],
  }).expect(1, { code: 'bar.override.done', reason: 'They are already allowed for this opening, or it has closed.', remedy: 'Refresh the page.' })
  unit.audit({ action: 'create', record: ['bar.outlet', outletId], detail: { allowed: input.accountId, openingId: opening!.id } })
  return { openingId: opening!.id }
}
