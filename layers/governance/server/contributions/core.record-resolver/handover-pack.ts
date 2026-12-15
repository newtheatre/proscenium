// A pack reads as its post and the year it hands over into; its parent is the post, so a grant or a
// fact on the post reaches it.
import { first } from '#kit'

export default {
  async resolve(id: string) {
    const row = await first<{ name: string, postId: string, yearFrom: string }>(
      'SELECT p.name, p.id AS postId, h.year_from AS yearFrom FROM governance_handover_packs h JOIN governance_posts p ON p.id = h.post_id WHERE h.id = ?', id)
    return row ? { title: `${row.name} handover, ${row.yearFrom.slice(0, 4)}`, to: `/console/governance/handover/${id}`, parent: { type: 'governance.post', id: row.postId } } : null // not-policy: the year of a date
  },
}
