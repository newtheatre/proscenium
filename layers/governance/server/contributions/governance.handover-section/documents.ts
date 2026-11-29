// Governance's own section: the documents this post owns, with where each stands.
import type { HandoverSection } from '../../points/handover-section'
import { listDocuments } from '../../register/documents'
import type { DocumentState } from '../../../shared/governance'

const STATES: Record<DocumentState, string> = { 'draft': 'draft', 'current': 'in force', 'review-due': 'review due', 'lapsed': 'lapsed', 'retired': 'retired' }

export default {
  label: 'governance.handover-sections.documents',
  order: 10, // not-policy: its place among the sections
  async render({ postId }) {
    const docs = await listDocuments('d.owner_post_id = ? AND d.retired_at IS NULL', postId)
    if (!docs.length) return null
    return { blocks: [{ kind: 'links', rows: docs.map(d => ({ label: `${d.title} (${STATES[d.state]})`, href: `/console/governance/documents/${d.id}` })) }] }
  },
} satisfies HandoverSection
