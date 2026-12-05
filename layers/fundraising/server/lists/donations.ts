// C2 Donations: the list's binding. Search is by reference or donor, applied by the route.
import { defineListSource } from '#kit'
import { donations } from '../db/schema'
import { donationsList } from '../../shared/lists'

export default defineListSource(donationsList, {
  table: donations,
  filters: {
    fund: { column: 'fundId' },
    campaign: { column: 'campaignId' },
    state: { column: 'state' },
    channel: { column: 'channel' },
    giftAid: { column: 'giftAid' },
    received: { column: 'receivedOn' },
  },
  sorts: {
    received: { columns: ['receivedOn'], bounded: 10_000 }, // not-policy: the deepest a list pages
    amount: { columns: ['amountMinor'], bounded: 10_000 }, // not-policy: as above
  },
  search: { gift: false, fund: false, channel: false, received: false, amount: false, giftAid: false, state: false },
})
