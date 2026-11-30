// Bar tabs (tab 3, "Bar tabs"; BAR-24): a running bill under a name. Opening a floating tab and
// charging a basket to one; the charge moves stock at once and posts nothing, because income is
// posted when the tab is paid. A charged sale is awaiting_payment with its tab and no intent.
import type { z } from 'zod'
import { all, first, newId, nowMs, refuse, requireAbility, useContext, useSetting, type UnitView } from '#kit'
import type { openTabInput } from './input'
import { ensureOpening } from './openings'
import { recordChecked, writeBasket } from './selling'
import { movementsOf, writeMovements } from './stock'

export interface TabRow { id: string, kind: 'staff' | 'floating', name: string | null, state: string, totalMinor: number, limitMinor: number | null, currency: string, sales: number, openedAt: number }

const say = (minor: number, currency: string) => new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(minor / 100) // not-policy: minor units to units

async function requireTabs(): Promise<void> {
  if (!await useSetting('bar.tabs.enabled')) refuse('bar.tabs.off', 'Bar tabs are switched off.', { status: 409, remedy: 'Ask a bar manager to switch them on in the bar\'s settings.' })
}

/** The limit a new tab copies: the setting, or none when it is 0. */
async function limitFor(kind: 'staff' | 'floating'): Promise<number | null> {
  const limit = await useSetting(kind === 'staff' ? 'bar.tabs.staff-limit' : 'bar.tabs.limit') as number
  return limit > 0 ? limit : null
}

const NAME_TAKEN = { code: 'bar.tab.name-taken', reason: 'A tab is already open under that name here.', remedy: 'Add to that tab, or give this one another name.' }

/** Opens a floating tab under a name at an outlet, starting the outlet's opening if it is not trading. */
export async function openFloatingTab(unit: UnitView, input: z.infer<typeof openTabInput>): Promise<string> {
  await requireTabs()
  const { actor } = useContext()
  await requireAbility(actor, 'bar.tab.open', ['bar.outlet', input.outletId])
  if (!await first('SELECT 1 FROM bar_outlets WHERE id = ? AND active = 1', input.outletId))
    refuse('bar.outlet.unknown', 'That outlet is not selling.', { status: 409, remedy: 'Choose another outlet.' })
  const at = nowMs()
  const id = newId('btab')
  await ensureOpening(unit, input.outletId, actor.accountId ?? null, at)
  unit.add({
    sql: `INSERT INTO bar_tabs (id, kind, realm, outlet_id, opening_id, holder_name, state, limit_minor, total_minor, currency, opened_by, opened_at, created_at, updated_at)
          SELECT ?, 'floating', 'audience', o.outlet_id, o.id, ?, 'open', ?, 0, ?, ?, ?, ?, ? FROM bar_openings o
           WHERE o.outlet_id = ? AND o.state = 'open'
             AND NOT EXISTS (SELECT 1 FROM bar_tabs t WHERE t.outlet_id = o.outlet_id AND t.kind = 'floating' AND t.state IN ('open', 'settling') AND lower(t.holder_name) = lower(?))`,
    params: [id, input.name, await limitFor('floating'), await useSetting('core.locale.currency') as string, actor.accountId, at, at, at, input.outletId, input.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'create', record: ['bar.tab', id], detail: { kind: 'floating', outletId: input.outletId } })
  return id
}

interface TabState { id: string, kind: 'staff' | 'floating', state: string, outlet_id: string | null, total_minor: number, limit_minor: number | null, currency: string }

const TAB_CLOSED = { code: 'bar.tab.not-open', reason: 'This tab is being paid, or has closed.', remedy: 'Choose another tab, or open a new one.' }

/**
 * Charges the till's basket to a tab, in one batch: the sale is written with its lines and moved to
 * the tab, its age check recorded and its stock taken. A charge past the limit is refused with both figures.
 */
export async function chargeToTab(unit: UnitView, tabId: string, value: unknown): Promise<{ saleId: string, totalMinor: number }> {
  await requireTabs()
  const tab = await first<TabState>('SELECT id, kind, state, outlet_id, total_minor, limit_minor, currency FROM bar_tabs WHERE id = ?', tabId)
  if (!tab) refuse('core.not-found', 'There is no such tab.', { status: 404 })
  if (tab!.state !== 'open') refuse(TAB_CLOSED.code, TAB_CLOSED.reason, { status: 409, remedy: TAB_CLOSED.remedy })
  const { actor } = useContext()
  const basket = await writeBasket(unit, value, { channel: 'till' })
  await requireAbility(actor, 'bar.tab.open', ['bar.outlet', basket.outletId])
  if (tab!.kind !== 'floating' || tab!.outlet_id !== basket.outletId)
    refuse('bar.tab.other-outlet', 'That tab belongs to another outlet.', { status: 409, remedy: 'Choose a tab opened here.' })
  const after = tab!.total_minor + basket.totalMinor
  const over = { code: 'bar.tab.over-limit', reason: `This would take the tab to ${say(after, tab!.currency)}. Its limit is ${say(tab!.limit_minor ?? 0, tab!.currency)}.`, remedy: 'Settle the tab, or ask a bar manager to raise its limit.' }
  if (tab!.limit_minor !== null && after > tab!.limit_minor) refuse(over.code, over.reason, { status: 409, remedy: over.remedy })
  const at = nowMs()
  unit.add({
    sql: `UPDATE bar_sales SET state = 'awaiting_payment', tab_id = ?, updated_at = ? WHERE id = ? AND state = 'open' AND total_minor = ?
            AND EXISTS (SELECT 1 FROM bar_tabs t WHERE t.id = ? AND t.state = 'open' AND (t.limit_minor IS NULL OR t.total_minor + ? <= t.limit_minor))`,
    params: [tabId, at, basket.saleId, basket.totalMinor, tabId, basket.totalMinor],
  }).expect(1, over)
  const place = await first<{ location_id: string | null }>('SELECT stock_location_id AS location_id FROM bar_outlets WHERE id = ?', basket.outletId)
  if (place?.location_id) writeMovements(unit, await movementsOf({ locationId: place.location_id, soldBy: actor.accountId!, lines: basket.lines, picks: basket.picks }), at)
  recordChecked(unit, basket, actor.accountId ?? null, at)
  unit.audit({ action: 'create', record: ['bar.sale', basket.saleId], detail: { outletId: basket.outletId, totalMinor: basket.totalMinor, tabId } })
  return { saleId: basket.saleId, totalMinor: after }
}

/** The floating tabs open at an outlet's opening, for the till, oldest first. */
export async function tabsAt(outletId: string): Promise<TabRow[]> {
  return await all<TabRow>(
    `SELECT t.id, t.kind, t.holder_name AS name, t.state, t.total_minor AS totalMinor, t.limit_minor AS limitMinor, t.currency, t.opened_at AS openedAt,
            (SELECT count(*) FROM bar_sales s WHERE s.tab_id = t.id AND s.state <> 'void') AS sales
       FROM bar_tabs t WHERE t.outlet_id = ? AND t.kind = 'floating' AND t.state IN ('open', 'settling') ORDER BY t.opened_at, t.id`,
    outletId,
  )
}
