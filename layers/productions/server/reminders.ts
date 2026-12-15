// Part 3 "Remind" (PD-19): each owner hears once a day of their open tasks due within the reminder
// period, and each lead gets the digest of overdue and coming tasks, daily or weekly on the day set.
import { sql } from 'drizzle-orm'
import { today, useDb, useSetting, wordsFrom, type UnitView } from '#kit'
import { canonicalAccount, notify } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import { addDays } from './task-dates'
import { currentRows } from './team-facts'

const say = wordsFrom(catalogue)
const DAY = 86_400 // not-policy: seconds in a day
const WEEK = 7 // not-policy: days in a week
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

interface Due { accountId: string, productionId: string, production: string, title: string, dueOn: string }

const days = async (key: 'productions.tasks.remind-before') => Math.round((await useSetting(key) as number) / DAY)

export async function dateWords() {
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return (date: string) => format.format(Date.parse(`${date}T12:00:00Z`))
}

/** Open dated tasks due by `until` on productions whose team is current, with who they are for. */
async function openTasks(until: string, forLeads: boolean): Promise<Due[]> {
  const members = await currentRows('member')
  const leads = await currentRows('lead')
  const owners = forLeads
    ? sql`SELECT DISTINCT m.account_id, m.production_id, NULL AS position_id ${leads}`
    : sql`SELECT m.account_id, m.production_id, m.position_id ${members}`
  const match = forLeads ? sql`h.production_id = t.production_id` : sql`t.owner_account_id IS NULL AND h.production_id = t.production_id AND h.position_id = t.owner_position_id`
  const who = forLeads ? sql`h.account_id` : sql`COALESCE(t.owner_account_id, h.account_id)`
  const rows = await useDb().all<{ account_id: string, production_id: string, production: string, title: string, due_on: string }>(sql`
    WITH holders AS (${owners}), current AS (SELECT DISTINCT m.production_id ${members})
    SELECT DISTINCT ${who} AS account_id, t.production_id, cp.title AS production, t.title, t.due_on
    FROM productions_tasks t
    JOIN core_productions cp ON cp.id = t.production_id
    LEFT JOIN holders h ON ${match}
    WHERE t.state = 'open' AND t.due_on IS NOT NULL AND t.due_on <= ${until}
      AND t.production_id IN (SELECT production_id FROM current) AND ${who} IS NOT NULL
    ORDER BY t.due_on, t.title`)
  const canonical = new Map<string, string>()
  for (const id of new Set(rows.map(r => r.account_id))) canonical.set(id, await canonicalAccount(id))
  return rows.map(r => ({ accountId: canonical.get(r.account_id)!, productionId: r.production_id, production: r.production, title: r.title, dueOn: r.due_on }))
}

function byAccount(rows: Due[]): Map<string, Due[]> {
  const out = new Map<string, Due[]>()
  for (const r of rows) out.set(r.accountId, [...out.get(r.accountId) ?? [], r])
  return out
}

/** Daily: one reminder per owner listing every open task of theirs due within the period; 0 days is off. */
export async function remindTasks(unit: UnitView): Promise<number> {
  const before = await days('productions.tasks.remind-before')
  if (before <= 0) return 0
  const on = await today()
  const date = await dateWords()
  const owners = byAccount(await openTasks(addDays(on, before), false))
  const line = (x: Due) => say(x.dueOn < on ? 'productions.reminders.overdue-line' : 'productions.reminders.line', { title: x.title, production: x.production, date: date(x.dueOn) })
  if (owners.size) {
    await notify(unit, 'productions.task.reminder', {
      to: [...owners].map(([accountId, tasks]) => ({ accountId, variables: { list: tasks.map(line).join('\n') }, dedupeKey: `reminder:${on}` })),
    })
  }
  return owners.size
}

/** Whether today is a digest day by the settings. */
async function digestToday(on: string): Promise<boolean> {
  const every = await useSetting('productions.tasks.digest') as string
  if (every === 'daily') return true
  return every === 'weekly' && WEEKDAYS[new Date(`${on}T12:00:00Z`).getUTCDay()] === await useSetting('productions.tasks.digest-day')
}

function digestText(tasks: Due[], on: string, date: (d: string) => string): string {
  const productions = new Map<string, Due[]>()
  for (const x of tasks) productions.set(x.productionId, [...productions.get(x.productionId) ?? [], x])
  return [...productions.values()].map((list) => {
    const overdue = list.filter(x => x.dueOn < on)
    const coming = list.filter(x => x.dueOn >= on)
    const lines = (xs: Due[]) => xs.map(x => say('productions.digest.line', { title: x.title, date: date(x.dueOn) }))
    return [
      say('productions.digest.production', { production: list[0]!.production }),
      ...(overdue.length ? [say('productions.digest.overdue', { count: overdue.length }), ...lines(overdue)] : []),
      ...(coming.length ? [say('productions.digest.coming', { count: coming.length }), ...lines(coming)] : []),
    ].join('\n')
  }).join('\n\n')
}

/** Daily at the digest's time: on a digest day, each lead with anything overdue or coming is sent one digest. */
export async function sendDigest(unit: UnitView): Promise<number> {
  const on = await today()
  if (!await digestToday(on)) return 0
  const daily = await useSetting('productions.tasks.digest') === 'daily'
  const until = addDays(on, (daily ? 1 : WEEK) + await days('productions.tasks.remind-before'))
  const date = await dateWords()
  const leads = byAccount(await openTasks(until, true))
  if (leads.size) {
    await notify(unit, 'productions.task.digest', {
      to: [...leads].map(([accountId, tasks]) => ({ accountId, variables: { list: digestText(tasks, on, date) }, dedupeKey: `digest:${on}` })),
    })
  }
  return leads.size
}
