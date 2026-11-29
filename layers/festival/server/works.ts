// An exhibition's works (FE-10, WK-1 to WK-7): made, changed, ordered, shown and withdrawn by staff,
// each with at most one image, and the public list that shows only what WK-6 and WK-7 allow.
import { all, first, newId, nowMs, refuse, useSetting, type UnitView } from '#kit'
import { accountLabel, attachFile, detachFile, fileUrl } from '#modules/core'
import type { ExhibitionSettings, PublicWork, PublicWorks, Work, WorkFields, WorkState, WorksView } from '../shared/works'
import { WORK_MOVES } from '../shared/works'

export const IMAGE_SLOT = 'festival.work-image'
const NOT_FOUND = () => refuse('core.not-found', 'There is no such work.', { status: 404 })

interface WorkRow extends Omit<Work, 'image' | 'artistLabel' | 'imageShown'> { productionId: string, imageShown: number }

const WORK = `w.id, w.title, w.artist_name AS artistName, w.medium, w.dimensions, w.year, w.description, w.location, w.sale, w.price,
  w.image_shown AS imageShown, w.image_credit AS imageCredit, w.state, w.sort, w.artist_account_id AS artistAccountId, e.production_id AS productionId`

export async function workRow(id: string): Promise<WorkRow> {
  const row = await first<WorkRow>(`SELECT ${WORK} FROM festival_works w JOIN festival_exhibitions e ON e.id = w.exhibition_id WHERE w.id = ?`, id)
  return row ?? NOT_FOUND()
}

async function production(id: string): Promise<{ id: string, title: string, state: string }> {
  const row = await first<{ id: string, title: string, state: string }>('SELECT id, title, state FROM core_productions WHERE id = ?', id)
  return row ?? refuse('core.not-found', 'There is no such production.', { status: 404 })
}

async function exhibitionOf(productionId: string): Promise<(ExhibitionSettings & { id: string }) | null> {
  const row = await first<Omit<ExhibitionSettings, 'showPrices'> & { id: string, showPrices: number }>(`SELECT id, works_from AS worksFrom, show_prices AS showPrices, enquiries,
    enquiries_email AS enquiriesEmail, order_by AS orderBy FROM festival_exhibitions WHERE production_id = ?`, productionId)
  return row ? { ...row, showPrices: !!row.showPrices } : null
}

/** Each work's image in use, by work. */
async function imagesOf(workIds: string[]): Promise<Map<string, { id: string, url: string, altText: string | null }>> {
  const rows = await all<{ id: string, owner_id: string, alt_text: string | null }>(`SELECT id, owner_id, alt_text FROM core_files
    WHERE owner_type = 'festival.work' AND slot = ? AND state = 'ready' AND attached_at IS NOT NULL AND owner_id IN (SELECT value FROM json_each(?))`, IMAGE_SLOT, JSON.stringify(workIds))
  return new Map(rows.map(r => [r.owner_id, { id: r.id, url: fileUrl(r.id), altText: r.alt_text }]))
}

const ORDER: Record<ExhibitionSettings['orderBy'], string> = { manual: 'w.sort, w.id', artist: 'lower(w.artist_name), lower(w.title), w.id', title: 'lower(w.title), w.id' }

async function rowsOf(productionId: string, orderBy: ExhibitionSettings['orderBy'], where = ''): Promise<WorkRow[]> {
  return all<WorkRow>(`SELECT ${WORK} FROM festival_works w JOIN festival_exhibitions e ON e.id = w.exhibition_id
    WHERE e.production_id = ? ${where} ORDER BY ${ORDER[orderBy]}`, productionId)
}

/** C3: every work of a production, drafts and withdrawn ones too, in the exhibition's order. */
export async function listWorks(productionId: string): Promise<WorksView> {
  const [p, exhibition, currency] = await Promise.all([production(productionId), exhibitionOf(productionId), useSetting('core.locale.currency')])
  const rows = exhibition ? await rowsOf(productionId, exhibition.orderBy) : []
  const images = await imagesOf(rows.map(r => r.id))
  const labels = new Map<string, string>()
  for (const a of new Set(rows.flatMap(r => r.artistAccountId ? [r.artistAccountId] : []))) labels.set(a, await accountLabel(a))
  const works = rows.map(({ productionId: _p, imageShown, ...r }) => ({ ...r, imageShown: !!imageShown, artistLabel: r.artistAccountId ? labels.get(r.artistAccountId) ?? null : null, image: images.get(r.id) ?? null }))
  return { productionId, title: p.title, currency: String(currency), exhibition, works }
}

/** WK-2: a work may be shown with a title and an artist, and a price when it is for sale. */
function checkShowable(fields: Pick<WorkFields, 'sale' | 'price'>, state: WorkState): void {
  if (state !== 'draft' && fields.sale === 'for-sale' && fields.price === null)
    refuse('festival.work.price-needed', 'A work for sale needs a price before it is shown.', { status: 422, fields: { price: 'Give the price.' } })
}

/** WK-8: a linked artist is a real account. */
async function checkArtist(accountId: string | null): Promise<void> {
  if (accountId && !await first('SELECT 1 AS one FROM core_accounts WHERE id = ?', accountId))
    refuse('festival.work.no-artist', 'There is no such person to link the work to.', { status: 422, fields: { artistAccountId: 'Choose the artist again.' } })
}

/** WK-1: the production's exhibition, made with its first work, then the work at the end, as a draft. */
export async function addWork(unit: UnitView, productionId: string, fields: WorkFields): Promise<{ workId: string }> {
  await production(productionId)
  await checkArtist(fields.artistAccountId)
  unit.add({ sql: 'INSERT OR IGNORE INTO festival_exhibitions (id, production_id, created_at, updated_at) VALUES (?, ?, ?, ?)', params: [newId('exh'), productionId, nowMs(), nowMs()] })
  const id = newId('exw')
  unit.add({
    sql: `INSERT INTO festival_works (id, exhibition_id, title, artist_name, medium, dimensions, year, description, location, sale, price, image_shown, image_credit, artist_account_id, state, sort, created_at, updated_at)
      SELECT ?1, e.id, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?15, 'draft', coalesce((SELECT max(sort) + 1 FROM festival_works WHERE exhibition_id = e.id), 0), ?13, ?13
      FROM festival_exhibitions e WHERE e.production_id = ?14`,
    params: [id, fields.title, fields.artistName, fields.medium, fields.dimensions, fields.year, fields.description, fields.location, fields.sale, fields.price, fields.imageShown ? 1 : 0, fields.imageCredit, nowMs(), productionId, fields.artistAccountId],
  }).expect(1)
  unit.audit({ action: 'create', record: ['festival.work', id], detail: { productionId } })
  return { workId: id }
}

export async function updateWork(unit: UnitView, id: string, patch: Partial<WorkFields>): Promise<void> {
  const row = await workRow(id)
  const next = { ...row, imageShown: !!row.imageShown, ...patch }
  checkShowable(next, row.state)
  if (patch.artistAccountId !== undefined) await checkArtist(patch.artistAccountId)
  unit.add({
    sql: `UPDATE festival_works SET title = ?, artist_name = ?, medium = ?, dimensions = ?, year = ?, description = ?, location = ?, sale = ?, price = ?, image_shown = ?, image_credit = ?, artist_account_id = ?, updated_at = ?
      WHERE id = ? AND state = ?`,
    params: [next.title, next.artistName, next.medium, next.dimensions, next.year, next.description, next.location, next.sale, next.price, next.imageShown ? 1 : 0, next.imageCredit, next.artistAccountId, nowMs(), id, row.state],
  }).expect(1, { code: 'festival.work.changed', reason: 'The work changed while you were editing it.', remedy: 'Reload the page and try again.' })
  unit.audit({ action: 'update', record: ['festival.work', id], detail: { fields: Object.keys(patch) } })
}

/** WK-2 to WK-4: show a draft, withdraw a shown work, or show a withdrawn one again. */
export async function moveWork(unit: UnitView, id: string, to: WorkState): Promise<void> {
  const row = await workRow(id)
  if (row.state === to) return
  if (!WORK_MOVES[row.state].includes(to)) refuse('festival.work.move', `A ${row.state} work cannot become ${to}.`, { status: 409 })
  checkShowable(row, to)
  unit.add({ sql: 'UPDATE festival_works SET state = ?, updated_at = ? WHERE id = ? AND state = ?', params: [to, nowMs(), id, row.state] })
    .expect(1, { code: 'festival.work.changed', reason: 'The work changed while you were looking at it.', remedy: 'Reload the page and try again.' })
  unit.audit({ action: 'state', record: ['festival.work', id], detail: { from: row.state, to } })
}

/** WK-5: only a draft is deleted; its image goes with it. */
export async function deleteWork(unit: UnitView, id: string): Promise<void> {
  const row = await workRow(id)
  if (row.state !== 'draft') refuse('festival.work.not-draft', 'Only a draft work can be deleted. Withdraw a shown work instead.', { status: 409 })
  for (const image of (await imagesOf([id])).values()) await detachFile(unit, image.id)
  unit.add({ sql: 'DELETE FROM festival_works WHERE id = ? AND state = \'draft\'', params: [id] }).expect(1, { code: 'festival.work.changed', reason: 'The work changed while you were looking at it.', remedy: 'Reload the page and try again.' })
  unit.audit({ action: 'delete', record: ['festival.work', id], detail: { productionId: row.productionId } })
}

/** The works in the order given; any work not named keeps its place after them. */
export function orderWorks(unit: UnitView, productionId: string, ids: readonly string[]): void {
  unit.add({
    sql: `UPDATE festival_works SET sort = (SELECT o.key FROM json_each(?1) o WHERE o.value = festival_works.id), updated_at = ?2
      WHERE exhibition_id = (SELECT id FROM festival_exhibitions WHERE production_id = ?3) AND id IN (SELECT value FROM json_each(?1))`,
    params: [JSON.stringify(ids), nowMs(), productionId],
  })
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { reordered: 'works', works: ids.length } })
}

export async function saveExhibition(unit: UnitView, productionId: string, s: ExhibitionSettings): Promise<void> {
  await production(productionId)
  if (s.enquiries === 'email' && !s.enquiriesEmail) refuse('festival.exhibition.email-needed', 'Give the address enquiries go to.', { status: 422, fields: { enquiriesEmail: 'Give an address.' } })
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO festival_exhibitions (id, production_id, works_from, show_prices, enquiries, enquiries_email, order_by, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
      ON CONFLICT (production_id) DO UPDATE SET works_from = ?3, show_prices = ?4, enquiries = ?5, enquiries_email = ?6, order_by = ?7, updated_at = ?8`,
    params: [newId('exh'), productionId, s.worksFrom, s.showPrices ? 1 : 0, s.enquiries, s.enquiries === 'email' ? s.enquiriesEmail : null, s.orderBy, at],
  })
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { exhibition: true } })
}

/** A described image put to use as the work's own, setting any earlier one aside. */
export async function useImage(unit: UnitView, id: string, fileId: string): Promise<void> {
  await workRow(id)
  const file = await first<{ alt_text: string | null }>('SELECT alt_text FROM core_files WHERE id = ? AND owner_type = \'festival.work\' AND owner_id = ? AND slot = ?', fileId, id, IMAGE_SLOT)
  if (!file) refuse('core.files.not-found', 'There is no such image for this work.', { status: 404 })
  if (!file!.alt_text?.trim()) refuse('festival.work.image-undescribed', 'Describe the image before it is used.', { status: 422, fields: { altText: 'Describe the image.' } })
  await attachFile(unit, fileId, { slot: IMAGE_SLOT, ownerType: 'festival.work', ownerId: id })
  unit.audit({ action: 'update', record: ['festival.work', id], detail: { image: fileId } })
}

export async function removeImage(unit: UnitView, id: string): Promise<void> {
  await workRow(id)
  for (const image of (await imagesOf([id])).values()) await detachFile(unit, image.id)
  unit.audit({ action: 'update', record: ['festival.work', id], detail: { image: null } })
}

/** WK-6: shown works of a published production, once the reveal time has passed. */
async function shownRows(productionId: string): Promise<{ rows: WorkRow[], exhibition: ExhibitionSettings & { id: string } } | null> {
  const [p, exhibition] = await Promise.all([production(productionId).catch(() => null), exhibitionOf(productionId)])
  if (!p || p.state !== 'published' || !exhibition) return null
  if (exhibition.worksFrom !== null && exhibition.worksFrom > nowMs()) return null
  return { rows: await rowsOf(productionId, exhibition.orderBy, 'AND w.state = \'shown\''), exhibition }
}

export async function hasPublicWorks(productionId: string): Promise<boolean> {
  return !!(await shownRows(productionId))?.rows.length
}

/** P6 and P7 (WK-6, WK-7): an image only when the artist agreed; no price unless prices are shown, and none once sold. */
export async function publicWorks(productionId: string): Promise<PublicWorks> {
  const [found, currency] = await Promise.all([shownRows(productionId), useSetting('core.locale.currency')])
  if (!found) return { currency: String(currency), enquiriesEmail: null, works: [] }
  const images = await imagesOf(found.rows.filter(r => r.imageShown).map(r => r.id))
  const works: PublicWork[] = found.rows.map((r) => {
    const image = images.get(r.id)
    return {
      id: r.id, title: r.title, artistName: r.artistName, medium: r.medium, dimensions: r.dimensions, year: r.year, description: r.description, sale: r.sale,
      price: found.exhibition.showPrices && r.sale === 'for-sale' ? r.price : null,
      image: image ? { url: image.url, altText: image.altText, credit: r.imageCredit } : null,
    }
  })
  return { currency: String(currency), enquiriesEmail: found.exhibition.enquiries === 'email' ? found.exhibition.enquiriesEmail : null, works }
}
