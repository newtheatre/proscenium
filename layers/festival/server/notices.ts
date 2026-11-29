// Telling planners (PL-5): a starred performance not yet ended that is rescheduled, moved or cancelled
// sends festival.plan-changed to each planner, less those another module already tells.
import { all, first, log, nowMs, theatreTimeZone, usePoint, useSetting, wordsFrom, type UnitView } from '#kit'
import { notify, placeName } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import type { ToldElsewhere } from './points/told-elsewhere'

export const CHANGES = ['rescheduled', 'moved', 'cancelled'] as const
export type PlanChange = typeof CHANGES[number]

const say = wordsFrom(catalogue)
const CHUNK = 90 // not-policy: the bound parameters one statement may carry (0006)

interface Subject { id: string, startsAt: number, endsAt: number, state: string, spaceId: string, venue: string, title: string, festival: string, slug: string }

const SUBJECT = `SELECT p.id, p.starts_at AS startsAt, p.ends_at AS endsAt, p.state, p.space_id AS spaceId, v.name AS venue, pr.title, s.name AS festival, s.slug
  FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id JOIN core_venues v ON v.id = p.venue_id
    JOIN festival_festivals f ON f.season_id = pr.season_id JOIN core_seasons s ON s.id = f.season_id
  WHERE p.id = ? AND f.state = 'announced'`

/** Of these planners, those no contributor already tells; one that fails tells nobody apart. */
async function notToldElsewhere(performanceId: string, accountIds: string[]): Promise<string[]> {
  const told = new Set<string>()
  for (const c of await usePoint<ToldElsewhere>('festival.told-elsewhere')) {
    try {
      for (const id of await c.value.accountsAlreadyTold(performanceId, accountIds)) told.add(id)
    }
    catch (error) {
      log.error('festival.told-elsewhere-failed', { contributor: c.id, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return accountIds.filter(id => !told.has(id))
}

async function words(p: Subject, change: PlanChange) {
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short', timeZone: await theatreTimeZone() }).format(p.startsAt)
  const place = await placeName(p.spaceId) ?? p.venue
  return {
    title: p.title,
    what: say(`festival.notice.what.${change}`),
    now: say(change === 'cancelled' ? 'festival.notice.was' : 'festival.notice.now', { when, place }),
    festival: p.festival,
    slug: p.slug,
  }
}

/** One chunk of planners told; returns the last account of the chunk when more may follow. */
export async function tellPlanners(unit: UnitView, job: { performanceId: string, change: PlanChange, after?: string }): Promise<string | null> {
  if (!await useSetting('festival.plan.notify')) return null
  const p = await first<Subject>(SUBJECT, job.performanceId)
  if (!p || p.endsAt <= nowMs()) return null
  const chunk = (await all<{ id: string }>(`SELECT e.account_id AS id FROM festival_plan_entries e
    WHERE e.performance_id = ? AND e.account_id > ? ORDER BY e.account_id LIMIT ${CHUNK}`, p.id, job.after ?? '')).map(r => r.id)
  if (!chunk.length) return null
  const to = await notToldElsewhere(p.id, chunk)
  if (to.length) {
    await notify(unit, 'festival.plan-changed', {
      to,
      variables: await words(p, job.change),
      subject: ['core.performance', p.id],
      dedupeKey: `plan-changed:${p.id}:${p.startsAt}:${p.spaceId}:${p.state}`,
    })
    unit.audit({ action: 'create', record: ['core.performance', p.id], detail: { told: to.length, change: job.change } })
  }
  return chunk.length === CHUNK ? chunk[chunk.length - 1]! : null
}
