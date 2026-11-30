// The command palette's searches (core.search-source, spec 05): donations by reference or donor, and
// campaigns, sponsorships and grants by name, answering ids for the record resolvers to show.
import { all } from '#kit'
import { listDonations } from './donations'

const MOST = 20 // not-policy: one page of palette results
const pattern = (q: string) => `%${q.toLowerCase()}%`
const ids = async (sql: string, q: string) => (await all<{ id: string }>(`${sql} LIMIT ${MOST}`, pattern(q))).map(r => r.id)

export const searchDonations = async (q: string) => (await listDonations({ q })).slice(0, MOST).map(d => d.id)
export const searchCampaigns = (q: string) => ids('SELECT id FROM fundraising_campaigns WHERE lower(title) LIKE ?1 OR lower(slug) LIKE ?1 ORDER BY opens_at DESC', q)
export const searchSponsorships = (q: string) => ids('SELECT id FROM fundraising_sponsorships WHERE lower(sponsor_name) LIKE ?1 ORDER BY created_at DESC', q)
export const searchGrants = (q: string) => ids('SELECT id FROM fundraising_grant_applications WHERE lower(title) LIKE ?1 OR lower(funder_name) LIKE ?1 ORDER BY created_at DESC', q)
