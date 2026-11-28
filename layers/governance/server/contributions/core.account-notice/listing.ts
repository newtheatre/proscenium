// GV-06.1: while new terms start as "ask", a holder who has not said whether they are named publicly
// is asked on My account, once per term, until they choose on Your posts.
import { useSetting } from '#kit'
import type { AccountNoticeSource } from '#modules/core'
import { unansweredTerms } from '../../mine'

export default {
  async notices(actor) {
    if (actor.kind !== 'person' || !actor.accountId || await useSetting('governance.committee.listing-default') !== 'ask') return []
    return (await unansweredTerms(actor.accountId)).map(r => ({
      id: r.id,
      tone: 'info' as const,
      icon: 'i-lucide-landmark',
      title: 'governance.notices.listing.title',
      description: 'governance.notices.listing.description',
      params: { post: r.postName },
      to: '/account/posts',
      action: 'governance.notices.listing.action',
    }))
  },
} satisfies AccountNoticeSource
