// A budget's holders (BC-14): people whoever manages budgets names on it. Holding is the fact
// budgets.holder-of, read from budgets_holders at each request, which the theatre maps to
// budgets.budget.hold (by default). Removing a holder takes effect on their next request.
import { all, can, first, nowMs, refuse, theatreTimeZone, useSetting, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { instantOfLocal, localDateOf, previousDate } from '#kit/clock'
import { accountLabel, canonicalAccount } from '#modules/core'

export interface Holder { accountId: string, name: string, addedAt: number }

/** The last committee year end gone by, as a local date (null while the year end is unset). */
async function lastYearEnd(): Promise<string | null> {
  const yearEnd = await useSetting('core.organisation.year-end') as string | null
  if (!yearEnd) return null
  const today = localDateOf(nowMs(), await theatreTimeZone())
  const year = Number(today.slice(0, 4)) // not-policy: the year of a YYYY-MM-DD date
  return `${year}-${yearEnd}` < today ? `${year}-${yearEnd}` : `${year - 1}-${yearEnd}`
}

/** When the committee year now running began (0 while the year end is unset): holding names before it have ended (0009). */
export async function holdingSince(): Promise<number> {
  const ended = await lastYearEnd()
  return ended ? instantOfLocal(previousDate(ended, -1), '00:00', await theatreTimeZone()) : 0
}

export async function holdersOn(budgetId: string): Promise<Holder[]> {
  const rows = await all<{ accountId: string, addedAt: number }>('SELECT account_id AS accountId, added_at AS addedAt FROM budgets_holders WHERE budget_id = ? AND added_at >= ? ORDER BY added_at', budgetId, await holdingSince())
  const out: Holder[] = []
  for (const r of rows) out.push({ accountId: await canonicalAccount(r.accountId), name: await accountLabel(r.accountId), addedAt: r.addedAt })
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Holders whose holding ended at a committee year end, each with the last day they held it, so the
 * budget page can offer to name them again (ruling 13). Someone holding it again now is left out.
 */
export async function lapsedHoldersOn(budgetId: string): Promise<(Holder & { heldUntil: string })[]> {
  const [since, current] = [await holdingSince(), await holdersOn(budgetId)]
  const rows = await all<{ accountId: string, addedAt: number }>('SELECT account_id AS accountId, added_at AS addedAt FROM budgets_holders WHERE budget_id = ? AND added_at < ? ORDER BY added_at', budgetId, since)
  const zone = await theatreTimeZone()
  const out: (Holder & { heldUntil: string })[] = []
  for (const r of rows) {
    const accountId = await canonicalAccount(r.accountId)
    if (current.some(h => h.accountId === accountId)) continue
    out.push({ accountId, name: await accountLabel(r.accountId), addedAt: r.addedAt, heldUntil: await heldUntil(r.addedAt, zone) })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/** The committee year end a holding named at `addedAt` ran to. */
async function heldUntil(addedAt: number, zone: string): Promise<string> {
  const yearEnd = await useSetting('core.organisation.year-end') as string
  const added = localDateOf(addedAt, zone)
  const year = Number(added.slice(0, 4)) // not-policy: the year of a YYYY-MM-DD date
  return `${year}-${yearEnd}` >= added ? `${year}-${yearEnd}` : `${year + 1}-${yearEnd}`
}

/** Whether the person behind this account holds the budget, whichever of their merged ids it names. */
export async function holds(accountId: string, budgetId: string): Promise<boolean> {
  return !!(await first(`SELECT 1 FROM budgets_holders WHERE budget_id = ?1 AND added_at >= ?3 AND account_id IN (${accountScopeSql('?2')})`, budgetId, accountId, await holdingSince()))
}

/** The budgets this person holds and may view, as the theatre maps holding to abilities ("Your budgets"). */
export async function budgetsHeldBy(actor: Actor): Promise<Set<string>> {
  if (!actor.accountId) return new Set()
  const rows = await all<{ id: string }>(`SELECT DISTINCT budget_id AS id FROM budgets_holders WHERE account_id IN (${accountScopeSql('?1')}) AND added_at >= ?2`, actor.accountId, await holdingSince())
  const out = new Set<string>()
  for (const { id } of rows) if ((await can(actor, 'budgets.budget.view', ['budgets.budget', id])).allowed) out.add(id)
  return out
}

/** Every holder of a budget, or of any budget when none is named, as surviving account ids, for the fact's holders(). */
export async function holderIds(budgetId?: string): Promise<string[]> {
  const rows = budgetId
    ? await all<{ id: string }>('SELECT account_id AS id FROM budgets_holders WHERE budget_id = ? AND added_at >= ?', budgetId, await holdingSince())
    : await all<{ id: string }>('SELECT DISTINCT account_id AS id FROM budgets_holders WHERE added_at >= ?', await holdingSince())
  return [...new Set(await Promise.all(rows.map(r => canonicalAccount(r.id))))].sort()
}

/** Names a holder. Not oneself: whoever manages budgets does not hand themselves approval of spending. */
export async function addHolder(unit: UnitView, actor: Actor, budgetId: string, accountId: string): Promise<void> {
  const person = await canonicalAccount(accountId)
  if (actor.accountId && person === await canonicalAccount(actor.accountId))
    refuse('budgets.holder.self', 'You cannot make yourself a holder of a budget.', { status: 403, remedy: 'Ask someone else who manages budgets.' })
  if (await holds(person, budgetId)) refuse('budgets.holder.already', 'They already hold this budget.', { status: 409 })
  // A name from an earlier committee year is renewed rather than added twice.
  unit.add({
    sql: `INSERT INTO budgets_holders (budget_id, account_id, added_by, added_at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT (budget_id, account_id) DO UPDATE SET added_by = excluded.added_by, added_at = excluded.added_at WHERE budgets_holders.added_at < ?5`,
    params: [budgetId, person, actor.accountId ?? null, nowMs(), await holdingSince()],
  })
    .expect(1, { code: 'budgets.holder.already', reason: 'They already hold this budget.' })
  unit.audit({ action: 'update', record: ['budgets.budget', budgetId], detail: { holderAdded: person } })
}

export async function removeHolder(unit: UnitView, budgetId: string, accountId: string): Promise<void> {
  if (!(await holds(accountId, budgetId))) refuse('core.not-found', 'They do not hold this budget.', { status: 404 })
  unit.add({ sql: `DELETE FROM budgets_holders WHERE budget_id = ?1 AND account_id IN (${accountScopeSql('?2')})`, params: [budgetId, accountId] }) // not-policy: numbered parameters
    .expect(1, { code: 'budgets.holder.changed', reason: 'Someone has just removed them.' })
  unit.audit({ action: 'update', record: ['budgets.budget', budgetId], detail: { holderRemoved: accountId } })
}
