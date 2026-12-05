// Fundraising's lists: what a person can filter, sort and search by. The source in server/lists
// binds each key to the table; search is applied by the route.
import { defineList } from '#kit/list-declaration'

const choices = (values: readonly string[]) => values.map(value => ({ value, label: value }))

/** C2 Donations. Gifts still being paid for, or never paid, are tries rather than gifts, so they show only when asked for. */
export const donationsList = defineList('fundraising.donations', {
  filters: {
    fund: { kind: 'choice', label: 'Fund' },
    campaign: { kind: 'choice', label: 'Campaign' },
    state: { kind: 'choices', label: 'State', options: choices(['received', 'refunded', 'pending', 'abandoned']) },
    channel: { kind: 'choices', label: 'How given', options: choices(['online', 'checkout', 'till', 'recorded', 'collection', 'regular']) },
    giftAid: { kind: 'choices', label: 'Gift Aid', options: choices(['none', 'eligible', 'claimed', 'adjusted', 'ineligible']) },
    received: { kind: 'dates', label: 'Received', presets: [{ value: '30d', label: 'Last 30 days' }, { value: '90d', label: 'Last 90 days' }] },
  },
  sorts: {
    received: { label: 'Received', type: 'date', natural: 'desc' },
    amount: { label: 'Amount', type: 'number', natural: 'desc' },
  },
  columns: {
    gift: { label: 'Gift', always: true },
    fund: { label: 'Fund' },
    channel: { label: 'How given' },
    received: { label: 'Received', sort: 'received', card: true },
    amount: { label: 'Amount', sort: 'amount', card: true },
    giftAid: { label: 'Gift Aid' },
    state: { label: 'State', card: true },
  },
  views: {
    received: { label: 'Received', filters: { state: 'received,refunded' } },
    unpaid: { label: 'Not paid', filters: { state: 'pending,abandoned' } },
    all: { label: 'All' },
  },
  defaultView: 'received',
  defaultSort: { key: 'received', order: 'desc' },
})
