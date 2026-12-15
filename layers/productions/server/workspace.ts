// The members' side of a production (S13, S14, S17; PD-05 and PD-06): the productions I am on, one
// production's workspace, and its schedule merged from every source by date.
import { z } from 'zod'
import { can, nowMs, refuse, today, usePoint } from '#kit'
import type { Actor } from '#kit'
import { getProduction, productionBySlug } from '#modules/core'
import type { MyProduction, ScheduleEntry, ScheduleUnavailable, Workspace } from '../shared/productions'
import type { ScheduleSource } from './points/schedule-entry'
import { myTeamRows } from './team-facts'
import { teamOf } from './team'
import { markLateFinishes, seesAges, underEighteen } from './under-18'

const DAY_MS = 86_400_000 // not-policy: a day

export async function myProductions(accountId: string): Promise<MyProduction[]> {
  const rows = await myTeamRows(accountId)
  const out = new Map<string, MyProduction>()
  const now = nowMs()
  for (const r of rows) {
    const over = r.lastEndsAt != null && r.lastEndsAt <= now
    const p = out.get(r.productionId) ?? { id: r.productionId, slug: r.slug, title: r.title, firstStartsAt: r.firstStartsAt, lastEndsAt: r.lastEndsAt, over, positions: [] }
    p.positions.push(r.characterName ? `${r.positionName}, ${r.characterName}` : r.positionName)
    out.set(r.productionId, p)
  }
  // PD-51: runs still to come or under way first, soonest first; then finished runs, the latest first.
  return [...out.values()].sort((a, b) => Number(a.over) - Number(b.over)
    || (a.over ? (b.lastEndsAt ?? 0) - (a.lastEndsAt ?? 0) : (a.firstStartsAt ?? Infinity) - (b.firstStartsAt ?? Infinity))
    || a.title.localeCompare(b.title))
}

interface Tab { id: string, ability: string | string[], component: string, order: number }

/** A production the viewer may see the team of, by slug; anyone else is told there is no such page. */
export async function workspaceOf(actor: Actor, slug: string): Promise<Workspace> {
  const found = await productionBySlug(slug)
  const allowed = found && (await can(actor, 'productions.team.view', ['core.production', found.id])).allowed
  if (!found || !allowed) refuse('core.not-found', 'There is no such production workspace.', { status: 404 })
  const production = await getProduction(found!.id)
  const record = ['core.production', production.id] as const
  const tabs: Workspace['tabs'] = []
  for (const { module, value } of await usePoint<Tab>('productions.workspace-tab')) {
    const abilities = Array.isArray(value.ability) ? value.ability : [value.ability]
    const may = await Promise.all(abilities.map(a => can(actor, a as never, record).then(d => !!d.allowed)))
    if (may.some(Boolean)) tabs.push({ id: value.id, labelKey: `${module}.workspace-tabs.${value.id.slice(value.id.indexOf('.') + 1)}.label`, component: value.component, order: value.order })
  }
  const team = await teamOf(production.id)
  return {
    production: { id: production.id, slug: production.slug, title: production.title, moved: found!.moved },
    team,
    underEighteen: await seesAges(actor, production.id) ? await underEighteen(team) : [],
    canSchedule: !!(await can(actor, 'productions.task.view', record)).allowed,
    canRights: !!(await can(actor, 'productions.licence.view', record)).allowed,
    canReports: !!(await can(actor, 'productions.report.view', record)).allowed,
    canManage: !!(await can(actor, 'productions.team.manage', record)).allowed,
    tabs: tabs.sort((a, b) => a.order - b.order),
  }
}

export const scheduleInput = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() })

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10) // not-policy: an ISO date's length

type Source = { module: string, id: string, value: ScheduleSource }

/** PD-06: the given sources the viewer may see, merged by date; one that fails is named, never shown as empty. */
export async function readSources(actor: Actor, productionId: string, window: { from: string, to: string }, sources: Source[]): Promise<{ entries: ScheduleEntry[], unavailable: ScheduleUnavailable[] }> {
  const entries: ScheduleEntry[] = []
  const unavailable: ScheduleUnavailable[] = []
  for (const { module, id, value } of sources) {
    if (!(await can(actor, value.ability as never, ['core.production', productionId])).allowed) continue
    try {
      for (const item of await value.read(productionId, window.from, window.to)) entries.push({ ...item, source: `${module}.${id}` })
    }
    catch {
      unavailable.push({ source: `${module}.${id}`, label: value.label })
    }
  }
  return { entries: entries.sort((a, b) => a.at - b.at || a.title.localeCompare(b.title)), unavailable }
}

export async function scheduleOf(actor: Actor, productionId: string, input: z.infer<typeof scheduleInput>): Promise<{ from: string, to: string, entries: ScheduleEntry[], unavailable: ScheduleUnavailable[] }> {
  const from = input.from ?? await today()
  const to = input.to ?? shift(from, 180) // not-policy: half a year ahead when no end is asked for
  const read = await readSources(actor, productionId, { from, to }, await usePoint<ScheduleSource>('productions.schedule-entry'))
  const entries = await seesAges(actor, productionId) ? await markLateFinishes(read.entries, await teamOf(productionId)) : read.entries
  return { from, to, entries, unavailable: read.unavailable }
}
