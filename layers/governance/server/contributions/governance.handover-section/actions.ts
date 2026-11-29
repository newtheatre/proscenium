// GV-29.4: the post's open actions, as counts and a link; the words stay on the actions list.
import { first, today } from '#kit'
import type { HandoverSection } from '../../points/handover-section'

export default {
  label: 'governance.handover-sections.actions',
  order: 20, // not-policy: its place among the sections
  async render({ postId }) {
    const row = await first<{ open: number, overdue: number }>(`SELECT count(*) AS open, coalesce(sum(due_on < ?2), 0) AS overdue
      FROM governance_actions WHERE owner_post_id = ?1 AND state = 'open'`, postId, await today())
    if (!row?.open) return null
    return { blocks: [
      { kind: 'figures', rows: [{ label: 'Open actions', value: row.open }, { label: 'Overdue', value: row.overdue }] },
      { kind: 'links', rows: [{ label: 'Your actions', href: '/account/actions' }] },
    ] }
  },
} satisfies HandoverSection
