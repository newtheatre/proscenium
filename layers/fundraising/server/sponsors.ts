// Sponsors acknowledged in public (FR-33, rule S4): an active sponsorship with acknowledgement on, its
// logo and its link, on the supporters page and the page of the production it covers. A sponsor may
// be a company from Companies, found through its record resolver so neither module imports the other.
import { all, first, nowMs, refuse, usePoint, type UnitView } from '#kit'
import { attachFile, detachFile, fileUrl } from '#modules/core'
import type { Sponsorship } from './sponsorships'

export const LOGO_SLOT = 'fundraising.sponsor-logo'
const COMPANY = 'companies.company'
const MOST_COMPANIES = 500 // not-policy: one picker's worth of companies

interface Resolver {
  resolve: (id: string) => Promise<{ title: string } | null>
  choices?: (limit: number) => Promise<{ id: string, title: string }[]>
}
const companies = async (): Promise<Resolver | undefined> => (await usePoint<Resolver>('core.record-resolver')).find(r => r.id === COMPANY)?.value

/** The company a sponsorship names, while Companies is on and the company is there. */
export async function companyOf(id: string): Promise<{ title: string } | null> {
  return (await companies())?.resolve(id) ?? null
}

/** The companies a sponsorship may name; none while Companies is off. */
export async function companyChoices(): Promise<{ id: string, title: string }[]> {
  return (await (await companies())?.choices?.(MOST_COMPANIES)) ?? []
}

export interface PublicSponsor {
  id: string
  name: string
  link: string | null
  logoUrl: string | null
  logoAlt: string | null
}

/** S4: active, acknowledged sponsors, all of them or those covering one production. */
export async function publicSponsors(productionId?: string): Promise<PublicSponsor[]> {
  const covering = productionId === undefined ? '' : "AND s.covers = 'production' AND s.production_id = ?"
  const rows = await all<Omit<PublicSponsor, 'logoUrl'> & { logoId: string | null }>(
    `SELECT s.id, s.sponsor_name AS name, s.link, f.id AS logoId, f.alt_text AS logoAlt FROM fundraising_sponsorships s
      LEFT JOIN core_files f ON f.id = s.logo_file_id AND f.state = 'ready'
      WHERE s.state = 'active' AND s.acknowledge = 1 ${covering}
      ORDER BY s.amount_minor DESC, lower(s.sponsor_name)`, ...(productionId === undefined ? [] : [productionId]))
  return rows.map(({ logoId, ...r }) => ({ ...r, logoUrl: logoId ? fileUrl(logoId) : null, logoAlt: logoId ? r.logoAlt : null }))
}

/** Whether a production's page has sponsors to thank: one cheap read. */
export async function hasSponsors(productionId: string): Promise<boolean> {
  return !!await first("SELECT 1 FROM fundraising_sponsorships WHERE state = 'active' AND acknowledge = 1 AND covers = 'production' AND production_id = ?", productionId)
}

const refuseClosed = (s: Sponsorship) => {
  if (s.state === 'withdrawn' || s.state === 'lapsed') refuse('fundraising.sponsorship.closed', 'This sponsorship has finished, so it cannot change.', { status: 409 })
}

/** Puts an uploaded, checked and described logo to use, setting aside the one it replaces. */
export async function useLogo(unit: UnitView, s: Sponsorship, fileId: string): Promise<void> {
  refuseClosed(s)
  await attachFile(unit, fileId, { slot: LOGO_SLOT, ownerType: 'fundraising.sponsorship', ownerId: s.id })
  unit.add({ sql: 'UPDATE fundraising_sponsorships SET logo_file_id = ?, updated_at = ? WHERE id = ?', params: [fileId, nowMs(), s.id] }).expect(1)
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', s.id], detail: { logo: 'set' } })
}

/** Takes the logo off; the file can be restored while Core keeps it. */
export async function removeLogo(unit: UnitView, s: Sponsorship): Promise<void> {
  refuseClosed(s)
  if (!s.logoFileId) refuse('fundraising.sponsorship.no-logo', 'This sponsorship has no logo.', { status: 409 })
  await detachFile(unit, s.logoFileId!)
  unit.add({ sql: 'UPDATE fundraising_sponsorships SET logo_file_id = NULL, updated_at = ? WHERE id = ? AND logo_file_id = ?', params: [nowMs(), s.id, s.logoFileId] }).expect(1)
  unit.audit({ action: 'update', record: ['fundraising.sponsorship', s.id], detail: { logo: 'removed' } })
}

/** The logo in use, as C12 shows it. */
export async function logoOf(fileId: string | null): Promise<{ url: string, alt: string | null } | null> {
  const row = fileId ? await first<{ alt: string | null }>("SELECT alt_text AS alt FROM core_files WHERE id = ? AND state = 'ready'", fileId) : null
  return row ? { url: fileUrl(fileId!), alt: row.alt } : null
}
