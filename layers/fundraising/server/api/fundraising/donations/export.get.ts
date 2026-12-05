// C2 as a CSV file: the view being looked at, every page of it, up to the list's deepest row. Audited as an export.
import { getQuery, setResponseHeader } from 'h3'
import { defineRoute, LIST_MAX_DEPTH, readListQuery, searchWords, wordsFrom } from '#kit'
import { toCsv } from '#kit/list-declaration'
import catalogue from '../../../../i18n/en-GB.json'
import source from '../../../lists/donations'
import { listDonations } from '../../../donations'

const say = wordsFrom(catalogue)
const units = (minor: number) => (minor / 100).toFixed(2) // not-policy: minor units to units; every currency taken here has two decimals
const COLUMNS = ['reference', 'donor', 'fund', 'channel', 'received', 'amount', 'refunded', 'currency', 'giftAid', 'state']
  .map(key => ({ key, label: say(`fundraising.donations.list.column.${key}`) }))

export default defineRoute({ ability: 'fundraising.donation.export', rateLimit: 'export' }, async (event, { unit }) => {
  const { format: _format, page: _page, size: _size, q, ...filters } = getQuery(event) as Record<string, string | string[] | undefined>
  const read = await readListQuery({ ...filters, q: undefined }, source)
  const { rows, total } = await listDonations({ ...read, limit: LIST_MAX_DEPTH, offset: 0 }, searchWords(((Array.isArray(q) ? q[0] : q) ?? '').trim()).words)
  unit.audit({ action: 'export', ability: 'fundraising.donation.export', detail: { list: 'fundraising.donations', rows: rows.length, total } })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="donations.csv"')
  return toCsv(rows.map(r => ({
    ...r,
    received: r.receivedOn ?? '',
    amount: units(r.amountMinor),
    refunded: units(r.refundedMinor),
    channel: say(`fundraising.channels.${r.channel}`),
    giftAid: say(`fundraising.gift-aid.status.${r.giftAid}`),
    state: say(`fundraising.states.${r.state}`),
  })), COLUMNS)
})
