// Communications' lists (part 5, S8): what a person can filter, sort and search by. The source in
// server/lists binds each key to the table.
import { defineList } from '#kit/list-declaration'

/** S8 Subscribers: one row per person on a list, the account's name or the address joined with. */
export const subscribersList = defineList('communications.subscribers', {
  filters: {
    state: {
      kind: 'choices',
      label: 'State',
      options: [
        { value: 'subscribed', label: 'Subscribed' },
        { value: 'pending', label: 'Waiting to confirm' },
        { value: 'unsubscribed', label: 'Left' },
      ],
    },
    source: {
      kind: 'choices',
      label: 'Joined by',
      options: [
        { value: 'signup', label: 'Sign-up' },
        { value: 'account', label: 'Their account' },
        { value: 'staff', label: 'Added by staff' },
        { value: 'checkout', label: 'Checkout' },
        { value: 'form', label: 'A form' },
        { value: 'import', label: 'Import' },
      ],
    },
  },
  sorts: {
    since: { label: 'Since', type: 'date', natural: 'desc' },
  },
  columns: {
    name: { label: 'Person', always: true },
    state: { label: 'State', card: true },
    source: { label: 'Joined by' },
    since: { label: 'Since', sort: 'since' },
  },
  views: {
    subscribed: { label: 'Subscribed', filters: { state: 'subscribed' } },
    pending: { label: 'Waiting to confirm', filters: { state: 'pending' } },
    left: { label: 'Left', filters: { state: 'unsubscribed' } },
    all: { label: 'Everyone' },
  },
  defaultView: 'subscribed',
  defaultSort: { key: 'since', order: 'desc' },
})
