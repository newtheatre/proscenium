// Governance's own section: the terms of this post in the year handed over, by dates and capacity only.
import { all, dayInWords } from '#kit'
import type { HandoverSection } from '../../points/handover-section'
import { LAST_DAY } from '../../terms'
import type { Capacity } from '../../../shared/governance'

// Stored in the pack as words, so the capacity is spelt out here rather than translated at read.
const CAPACITY: Record<Capacity, string> = { 'elected': 'Elected', 'appointed': 'Appointed', 'co-opted': 'Co-opted', 'acting': 'Acting' }

export default {
  label: 'governance.handover-sections.terms',
  order: 30, // not-policy: its place among the sections
  async render({ postId, committeeYear }) {
    const rows = await all<{ startsOn: string, last: string | null, capacity: Capacity }>(`SELECT t.starts_on AS startsOn, ${LAST_DAY} AS last, t.capacity
      FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id
      WHERE t.post_id = ?1 AND t.starts_on <= ?3 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?2 ORDER BY t.starts_on`, postId, committeeYear.from, committeeYear.to)
    if (!rows.length) return null
    return { blocks: [{ kind: 'figures', rows: rows.map(r => ({ label: `${dayInWords(r.startsOn)} to ${r.last ? dayInWords(r.last) : 'no set end'}`, value: CAPACITY[r.capacity] })) }] }
  },
} satisfies HandoverSection
