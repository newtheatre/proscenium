// WK-8 and WK-9: an artist linked to a work sees it under My works and may hide its image or withdraw
// it at once; staff who manage the production are told. Erasure clears the link and keeps the name.
import { all, first, nowMs, refuse, wordsFrom, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { holdersOf, notify } from '#modules/core'
import type { MyWork, TakeDown } from '../shared/works'
import { IMAGE_SLOT, workRow } from './works'
import catalogue from '../i18n/en-GB.json'

const say = wordsFrom(catalogue)

const HAS_IMAGE = `EXISTS (SELECT 1 FROM core_files f WHERE f.owner_type = 'festival.work' AND f.owner_id = w.id AND f.slot = '${IMAGE_SLOT}' AND f.state = 'ready' AND f.attached_at IS NOT NULL)`

/** A2: the person's works, newest production first. */
export async function myWorks(actor: Actor): Promise<{ works: MyWork[] }> {
  if (actor.kind !== 'person' || !actor.accountId) return { works: [] }
  const rows = await all<Omit<MyWork, 'imageShown' | 'hasImage'> & { imageShown: number, hasImage: number }>(`SELECT w.id, w.title, p.title AS productionTitle, w.state,
      w.image_shown AS imageShown, ${HAS_IMAGE} AS hasImage
    FROM festival_works w JOIN festival_exhibitions e ON e.id = w.exhibition_id JOIN core_productions p ON p.id = e.production_id
    WHERE w.artist_account_id IN (${accountScopeSql('?1')}) ORDER BY p.created_at DESC, w.sort, w.id`, actor.accountId)
  return { works: rows.map(r => ({ ...r, imageShown: !!r.imageShown, hasImage: !!r.hasImage })) }
}

/** How many works are credited to the person: My account shows My works only to an artist with one. */
export async function myWorkCount(actor: Actor): Promise<number> {
  if (actor.kind !== 'person' || !actor.accountId) return 0
  return (await first<{ n: number }>(`SELECT count(*) AS n FROM festival_works WHERE artist_account_id IN (${accountScopeSql('?1')})`, actor.accountId))?.n ?? 0
}

const CHANGE: Record<TakeDown, { sql: string, done: (r: { imageShown: number, state: string }) => boolean }> = {
  'hide-image': { sql: 'UPDATE festival_works SET image_shown = 0, updated_at = ?1 WHERE id = ?2 AND image_shown = 1', done: r => !r.imageShown },
  'withdraw': { sql: 'UPDATE festival_works SET state = \'withdrawn\', updated_at = ?1 WHERE id = ?2 AND state = \'shown\'', done: r => r.state !== 'shown' },
}

/** WK-8: the takedown, at once; staff with the production's works are told unless it was already done. */
export async function takeDown(unit: UnitView, actor: Actor, id: string, what: TakeDown): Promise<{ changed: boolean }> {
  const row = await workRow(id)
  if (what === 'withdraw' && row.state === 'draft') refuse('festival.work.not-shown', 'This work is not shown, so there is nothing to withdraw.', { status: 409 })
  if (CHANGE[what].done(row)) return { changed: false }
  unit.add({ sql: CHANGE[what].sql, params: [nowMs(), id] })
    .expect(1, { code: 'festival.work.changed', reason: 'The work changed while you were looking at it.', remedy: 'Reload the page and try again.' })
  unit.audit({ action: 'update', record: ['festival.work', id], detail: { takeDown: what } })
  unit.announce('festival.work.taken-down', { workId: id, productionId: row.productionId }, { record: ['festival.work', id] })
  const staff = (await holdersOf('festival.work.manage', ['core.production', row.productionId])).filter(a => a !== actor.accountId)
  const production = await first<{ title: string }>('SELECT title FROM core_productions WHERE id = ?', row.productionId)
  if (staff.length) {
    await notify(unit, 'festival.work-taken-down', {
      to: staff,
      variables: { title: row.title, artist: row.artistName, production: production?.title ?? '', what: say(`festival.notice.took-down.${what}`), productionId: row.productionId },
      subject: ['festival.work', id],
    })
  }
  return { changed: true }
}

/** WK-9: an erased artist's works keep their credited name and lose the link. */
export function eraseArtist(unit: UnitView, accountId: string): void {
  unit.add({ sql: `UPDATE festival_works SET artist_account_id = NULL, updated_at = ?1 WHERE artist_account_id IN (${accountScopeSql('?2')})`, params: [nowMs(), accountId] })
}
