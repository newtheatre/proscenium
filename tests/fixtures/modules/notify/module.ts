// A second test fixture: listens to seats.sold, so events cross a module boundary, and sends an
// email through core's notifyAddress from its own job.
import { z } from 'zod'
import { defineModule, job } from '#kit'
import { tables } from './server/db/schema'

export default defineModule({
  id: 'notify',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  uses: ['seats'],
  tables,
  events: { listens: { 'seats.performance.sold': 'on-sold' } },
  jobs: {
    'notify.send-ticket': job({ payload: z.object({ address: z.string(), link: z.string(), key: z.string().optional() }), retries: 3 }),
  },
  contributes: {
    'core.notification-type': [{
      id: 'notify.ticket-ready',
      category: 'transactional',
      side: 'audience',
      channels: ['email'],
      lane: 'prompt',
      variables: { link: 'url', seat: 'text' },
      wording: { 'en-GB': { subject: 'Your ticket for {{ theatre }}', body: 'Your seat is **{{ seat }}**.\n\n[Open your ticket]({{ link }})\n\nSee you soon.' } },
    }, {
      // For notify(): a receipt by email and to the inbox, which nobody can switch off.
      id: 'notify.receipt',
      category: 'transactional',
      side: 'audience',
      channels: ['email', 'inbox'],
      variables: { order: 'text' },
      link: '/account/orders/{{ order }}',
      wording: { 'en-GB': { subject: 'Your order {{ order }}', body: 'Thank you for order **{{ order }}**.' } },
    }, {
      // An optional message on the members' side, which a person may switch off.
      id: 'notify.rota-reminder',
      category: 'optional',
      side: 'members',
      channels: ['email', 'inbox'],
      topic: 'notify.rota',
      lane: 'bulk',
      variables: { shift: 'text' },
      wording: { 'en-GB': { subject: 'Your shift: {{ shift }}', body: 'You are on the rota for {{ shift }}.' } },
    }, {
      // An optional message that may wait for a person's digest (C-33).
      id: 'notify.news-item',
      category: 'optional',
      side: 'members',
      channels: ['email', 'inbox'],
      topic: 'notify.news',
      digest: true,
      variables: { headline: 'text' },
      wording: { 'en-GB': { subject: 'News: {{ headline }}', body: '{{ headline }} is announced.' } },
    }, {
      // A link that signs someone in: sealed at rest, sent by email only.
      id: 'notify.invite',
      category: 'transactional',
      side: 'members',
      channels: ['email'],
      variables: { link: 'sealed' },
      wording: { 'en-GB': { subject: 'You are invited', body: 'Join the team.\n\n[Accept the invitation]({{ link }})' } },
    }],
    'core.notification-topic': [{ id: 'notify.rota', side: 'members' }, { id: 'notify.news', side: 'members' }],
    // Not a real handler: it notes who each erasure was, for the erasure scan run after every file.
    'core.erasure-handler': [{ id: 'notify.watch', file: 'watch' }],
  },
})
